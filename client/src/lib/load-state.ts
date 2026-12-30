export function shouldShowEmptyState(
  loading: boolean,
  loaded: boolean,
  itemCount: number,
) {
  return !loading && loaded && itemCount === 0;
}

export function formatLoadedCount(
  loading: boolean,
  loaded: boolean,
  count: number,
) {
  return !loading && loaded ? ` (${count})` : "";
}
