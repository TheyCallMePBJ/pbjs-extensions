// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  AdvancedSearchForm,
  Section,
  TriStateSelectRow,
  closureSelector,
  type FormSectionElement,
  type Tag,
} from "@paperback/types";

import type { SearchMetadata } from "./models";

export class SearchForm extends AdvancedSearchForm {
  private genres: Exclude<SearchMetadata["genres"], undefined>;

  constructor(
    private readonly genreOptions: Tag[],
    metadata: SearchMetadata | undefined,
  ) {
    super();
    this.genres = metadata?.genres ?? {};
  }

  override getSections(): FormSectionElement<unknown>[] {
    return [
      Section({ id: "filters", footer: "Filters are ignored when searching for a title." }, [
        TriStateSelectRow("genres", {
          title: "Genres",
          layout: "flow",
          items: this.genreOptions,
          value: { ...this.genres },
          allowExclusion: true,
          allowEmptySelection: true,
          onValueChange: closureSelector(this, "genres", async (value: typeof this.genres) => {
            this.genres = value;
            this.reloadForm();
          }),
        }),
      ]),
    ];
  }

  override getSearchQueryMetadata(): SearchMetadata {
    return { genres: this.genres };
  }
}
