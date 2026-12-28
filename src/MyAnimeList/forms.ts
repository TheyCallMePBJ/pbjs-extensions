// SPDX-FileCopyrightText: 2023 Netsky
// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: GPL-3.0-or-later

import {
  ButtonRow,
  closureSelector,
  Form,
  InputRow,
  LabelRow,
  NavigationRow,
  OAuthButtonRow,
  Section,
  SelectRow,
  StepperRow,
  type FormSectionElement,
} from "@paperback/types";

import { getSyncStatus } from "../shared/progress";
import {
  API,
  AUTHORIZE_URL,
  CLIENT_ID,
  LIST_STATUSES,
  REDIRECT_URL,
  TOKEN_URL,
  TRACKING_FIELDS,
  type ListStatus,
  type ListStatusId,
  type Manga,
} from "./models";
import { formEncode, getSession, makeRequest, saveLogin, setSession } from "./network";
import { parseManga, parseUser } from "./parsers";

function getUsername(): string | undefined {
  return (Application.getState("username") as string | null | undefined) ?? undefined;
}

function getDefaultStatus(): ListStatusId {
  return (Application.getState("newEntryStatus") as ListStatusId | undefined) ?? "reading";
}

export class SettingsForm extends Form {
  private error?: string;

  override getSections(): FormSectionElement<unknown>[] {
    const session = getSession();
    if (!session) {
      return [
        Section({ id: "login", footer: this.error }, [
          OAuthButtonRow("login", {
            title: "Log In",
            subtitle: "Log in to MyAnimeList to sync your reading progress.",
            authorizeEndpoint: AUTHORIZE_URL,
            clientId: CLIENT_ID,
            redirectUri: REDIRECT_URL,
            responseType: {
              type: "pkce",
              tokenEndpoint: TOKEN_URL,
              pkceCodeLength: 64,
              // The only method that MyAnimeList supports
              pkceCodeMethod: "plain",
              formEncodeGrant: true,
            },
            onSuccess: closureSelector(this, "login", async (first: string, second?: string) => {
              saveLogin(first, second);
              await this.loadUsername();
            }),
          }),
        ]),
      ];
    }

    return [
      Section({ id: "account", header: "Account", footer: this.error }, [
        LabelRow("username", { title: "Logged In As", value: getUsername() ?? "Unknown" }),
        LabelRow("expires", {
          title: "Session Renews Before",
          value: new Date(session.expires_in * 1000).toISOString().slice(0, 10),
        }),
        ButtonRow("logout", {
          title: "Log Out",
          onSelect: closureSelector(this, "logout", async () => {
            setSession(undefined);
            Application.setState(null, "username");
            this.reloadForm();
          }),
        }),
      ]),
      Section({ id: "tracking", header: "Tracking" }, [
        SelectRow("newEntryStatus", {
          title: "Status for New Entries",
          subtitle: "Preselected when you track a title that isn't on your list yet.",
          layout: "list",
          items: LIST_STATUSES,
          value: [getDefaultStatus()],
          minItemCount: 1,
          maxItemCount: 1,
          onValueChange: closureSelector(this, "newEntryStatus", async (value: string[]) => {
            Application.setState(value[0], "newEntryStatus");
            this.reloadForm();
          }),
        }),
        LabelRow("lastSync", { title: "Last Sync", subtitle: getSyncStatus() }),
      ]),
    ];
  }

  private async loadUsername(): Promise<void> {
    this.error = undefined;
    try {
      const user = parseUser(await makeRequest({ url: `${API}/users/@me`, method: "GET" }));
      Application.setState(user.name, "username");
    } catch (error) {
      this.error = String(error);
    }
    this.reloadForm();
  }
}

export class TrackingForm extends Form {
  override readonly requiresExplicitSubmission = true;

  private manga?: Manga;
  private entry: ListStatus = {};
  private error?: string;

  constructor(private readonly mangaId: string) {
    super();
  }

  override formWillAppear(): void {
    // Also called when returning from the status selection, which should keep the changes
    if (!this.manga) void this.load();
  }

  async load(): Promise<void> {
    try {
      this.manga = parseManga(
        await makeRequest({
          url: `${API}/manga/${this.mangaId}?fields=${TRACKING_FIELDS}`,
          method: "GET",
        }),
      );
      this.entry = { status: getDefaultStatus(), ...this.manga.my_list_status };
    } catch (error) {
      this.error = String(error);
    }
    this.reloadForm();
  }

  override getSections(): FormSectionElement<unknown>[] {
    if (this.error) {
      return [Section("error", [LabelRow("error", { title: "Error", subtitle: this.error })])];
    }
    if (!this.manga) return [Section("loading", [LabelRow("loading", { title: "Loading…" })])];

    const { entry, manga } = this;
    return [
      Section(
        {
          id: "progress",
          header: "Progress",
          footer: manga.my_list_status ? undefined : "This title is added to your list on submit.",
        },
        [
          SelectRow("status", {
            title: "Status",
            layout: "list",
            items: LIST_STATUSES,
            value: [entry.status ?? getDefaultStatus()],
            minItemCount: 1,
            maxItemCount: 1,
            onValueChange: closureSelector(this, "status", async (value: string[]) => {
              entry.status = value[0] as ListStatusId;
              this.reloadForm();
            }),
          }),
          this.stepperRow("num_chapters_read", "Chapters", manga.num_chapters),
          this.stepperRow("num_volumes_read", "Volumes", manga.num_volumes),
          this.stepperRow("score", "Score", 10),
          this.stepperRow("num_times_reread", "Times Reread"),
        ],
      ),
      Section({ id: "notes", header: "Notes" }, [
        InputRow("comments", {
          title: "Notes",
          value: entry.comments ?? "",
          onValueChange: closureSelector(this, "comments", async (value: string) => {
            entry.comments = value;
          }),
        }),
      ]),
      ...(manga.my_list_status
        ? [
            Section("delete", [
              NavigationRow("delete", {
                title: "Remove from List",
                form: new DeletionForm(this.mangaId),
              }),
            ]),
          ]
        : []),
    ];
  }

  private stepperRow(
    id: "num_chapters_read" | "num_volumes_read" | "score" | "num_times_reread",
    title: string,
    maxValue?: number,
  ) {
    const value = this.entry[id] ?? 0;
    return StepperRow(id, {
      title,
      value,
      minValue: 0,
      // The totals are zero when they are unknown, and can be behind the actual number
      maxValue: Math.max(maxValue || 9999, value),
      stepValue: 1,
      loopOver: false,
      onValueChange: closureSelector(this, id, async (newValue: number) => {
        this.entry[id] = Math.round(newValue);
        this.reloadForm();
      }),
    });
  }

  override async formDidSubmit(): Promise<void> {
    if (!this.manga) return;

    const { status, score, num_chapters_read, num_volumes_read, num_times_reread, comments } =
      this.entry;
    await updateListStatus(this.mangaId, {
      status,
      score,
      num_chapters_read,
      num_volumes_read,
      num_times_reread,
      comments,
    });
  }
}

export async function updateListStatus(mangaId: string, changes: ListStatus): Promise<void> {
  await makeRequest({
    url: `${API}/manga/${mangaId}/my_list_status`,
    method: "PUT",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: formEncode(changes),
  });
}

class DeletionForm extends Form {
  private isDeleted = false;

  constructor(private readonly mangaId: string) {
    super();
  }

  override getSections(): FormSectionElement<unknown>[] {
    if (this.isDeleted) {
      return [Section("deleted", [LabelRow("deleted", { title: "Removed from your list" })])];
    }

    return [
      Section(
        {
          id: "delete",
          footer:
            "This deletes your progress, score, and notes from MyAnimeList. It can't be undone.",
        },
        [
          ButtonRow("delete", {
            title: "Remove from List",
            onSelect: closureSelector(this, "delete", async () => {
              await makeRequest({
                url: `${API}/manga/${this.mangaId}/my_list_status`,
                method: "DELETE",
              });
              this.isDeleted = true;
              this.reloadForm();
            }),
          }),
        ],
      ),
    ];
  }
}
