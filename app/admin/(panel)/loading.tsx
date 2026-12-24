export default function Loading() {
  return (
    <div className="grid gap-4 px-3 pt-3 sm:px-4 md:px-1 md:pt-1" role="status" aria-label="Loading">
      <div className="admin-skeleton h-9 w-48" />
      <div className="admin-skeleton h-24" />
      <div className="admin-skeleton h-80" />
    </div>
  );
}
