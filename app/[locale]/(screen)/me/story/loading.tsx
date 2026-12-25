export default function Loading() {
  return (
    <div data-loading className="grid min-h-dvh place-items-center bg-[#16122e]">
      <div className="h-dvh w-full animate-pulse bg-hero sm:h-[min(92dvh,56rem)] sm:w-auto sm:aspect-[9/16] sm:rounded-3xl" />
    </div>
  );
}
