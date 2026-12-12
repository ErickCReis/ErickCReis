import { createSignal, onSettled, Show } from "solid-js";
import { formatViewCountLabel, registerPostView } from "@web/lib/blog-views";

type PostViewCounterProps = {
  slug: string;
};

export function PostViewCounter(props: PostViewCounterProps) {
  const [label, setLabel] = createSignal("-- views");
  const [hasError, setHasError] = createSignal(false);

  onSettled(() => {
    let isDisposed = false;

    const load = async () => {
      try {
        const result = await registerPostView(props.slug);
        if (isDisposed) return;
        setLabel(formatViewCountLabel(result.totalViews));
      } catch {
        if (isDisposed) return;
        setHasError(true);
      }
    };

    let handleVisibilityChange: (() => void) | undefined;

    if (document.visibilityState === "visible") {
      void load();
    } else {
      handleVisibilityChange = () => {
        if (document.visibilityState !== "visible") return;
        if (handleVisibilityChange) {
          document.removeEventListener("visibilitychange", handleVisibilityChange);
        }
        void load();
      };

      document.addEventListener("visibilitychange", handleVisibilityChange);
    }

    return () => {
      isDisposed = true;
      if (handleVisibilityChange) {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
    };
  });

  return (
    <Show when={!hasError()}>
      <span aria-live="polite">{label()}</span>
    </Show>
  );
}
