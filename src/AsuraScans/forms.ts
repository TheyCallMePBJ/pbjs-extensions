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

import { STATUSES, TYPES, type SearchMetadata } from "./models";

export class SearchForm extends AdvancedSearchForm {
  private metadata: SearchMetadata;

  constructor(
    private readonly genreOptions: Tag[],
    metadata: SearchMetadata | undefined,
  ) {
    super();
    this.metadata = { ...metadata };
  }

  override getSections(): FormSectionElement<unknown>[] {
    return [
      Section("filters", [
        SelectRow("genres", {
          title: "Genres",
          layout: "flow",
          items: this.genreOptions,
          value: [...(this.metadata.genres ?? [])],
          minItemCount: 0,
          maxItemCount: this.genreOptions.length,
          onValueChange: closureSelector(this, "genres", async (value: string[]) => {
            this.metadata.genres = value;
            this.reloadForm();
          }),
        }),
        this.singleSelectRow("status", "Status", STATUSES),
        this.singleSelectRow("type", "Type", TYPES),
      ]),
    ];
  }

  private singleSelectRow(id: "status" | "type", title: string, items: Tag[]) {
    const value = this.metadata[id];
    return SelectRow(id, {
      title,
      layout: "list",
      items,
      value: value ? [value] : [],
      minItemCount: 0,
      maxItemCount: 1,
      onValueChange: closureSelector(this, id, async (newValue: string[]) => {
        this.metadata[id] = newValue[0];
        this.reloadForm();
      }),
    });
  }

  override getSearchQueryMetadata(): SearchMetadata {
    return this.metadata;
  }
}
