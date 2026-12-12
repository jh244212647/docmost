import { useQuery, UseQueryResult } from "@tanstack/react-query";
import { searchPage } from "@/features/search/services/search-service";
import {
  IPageSearch,
  IPageSearchParams,
} from "@/features/search/types/search.types";

export type UnifiedSearchResult = IPageSearch;

export interface UseUnifiedSearchParams extends IPageSearchParams {}

export function useUnifiedSearch(
  params: UseUnifiedSearchParams,
  enabled: boolean = true,
): UseQueryResult<UnifiedSearchResult[], Error> {
  const hasCriteria =
    !!params.query ||
    (params.labelIds?.length ?? 0) > 0 ||
    !!params.creatorId;

  return useQuery({
    queryKey: ["unified-search", params],
    queryFn: () => searchPage(params),
    enabled: hasCriteria && enabled,
    // keep previous results while the next query is loading
    placeholderData: (previousData) =>
      hasCriteria ? previousData : undefined,
  });
}
