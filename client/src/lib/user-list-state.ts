export function shouldShowNoUsers(
  loading: boolean,
  userCount: number,
  loaded = true,
) {
  return !loading && loaded && userCount === 0;
}
