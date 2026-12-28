// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  AdvancedSearchForm,
  closureSelector,
  Section,
  SelectRow,
  type FormSectionElement,
  type Tag,
} from "@paperback/types";

import { STATUSES, type SearchMetadata } from "./models";

export class SearchForm extends AdvancedSearchForm {
  private genres: string[];
  private status: string;

  constructor(
    private readonly genreOptions: Tag[],
    metadata: SearchMetadata | undefined,
  ) {
    super();
    this.genres = metadata?.genres ?? [];
    this.status = metadata?.status ?? "all";
  }

  override getSections(): FormSectionElement<unknown>[] {
    return [
      Section({ id: "filters", footer: "Filters are ignored when searching for a title." }, [
        SelectRow("genres", {
          title: "Genres",
          layout: "flow",
          items: this.genreOptions,
          value: [...this.genres],
          minItemCount: 0,
          maxItemCount: this.genreOptions.length,
          onValueChange: closureSelector(this, "genres", async (value: string[]) => {
            this.genres = value;
            this.reloadForm();
          }),
        }),
        SelectRow("status", {
          title: "Status",
          layout: "list",
          items: STATUSES,
          value: [this.status],
          minItemCount: 1,
          maxItemCount: 1,
          onValueChange: closureSelector(this, "status", async (value: string[]) => {
            this.status = value[0] ?? "all";
            this.reloadForm();
          }),
        }),
      ]),
    ];
  }

  override getSearchQueryMetadata(): SearchMetadata {
    return { genres: this.genres, status: this.status };
  }
}
