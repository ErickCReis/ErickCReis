import { clsx } from "clsx";
import { formatCursorPosition } from "@web/lib/cursor";
import type { CursorState } from "@web/types/home";
import { For, createMemo } from "solid-js";
import type { JSX } from "@solidjs/web";
import { t } from "virtual:translate";

type CursorPresenceLayerProps = {
  cursors: CursorState[];
  isStatsHovered: boolean;
};

type CursorMarkerProps = {
  cursor: () => CursorState | undefined;
  isStatsHovered: boolean;
  smooth: boolean;
};

function CursorMarker(props: CursorMarkerProps) {
  const x = () => props.cursor()?.x ?? 0;
  const y = () => props.cursor()?.y ?? 0;
  const position = () => formatCursorPosition(x(), y());
  const style = createMemo<JSX.CSSProperties>(() => {
    const cursor = props.cursor();
    if (!cursor) {
      return {};
    }

    return {
      "--cursor-x": `${x()}px`,
      "--cursor-y": `${y()}px`,
      "--cursor-color": cursor.color,
    };
  });
  const cursorLabel = () => props.cursor()?.label ?? "";
  const isSelf = () => props.cursor()?.isSelf ?? false;
  const opensToLeft = () => x() - window.scrollX > document.documentElement.clientWidth / 2;

  if (!props.cursor()) {
    return null;
  }

  return (
    <div
      class={clsx(
        "absolute top-0 left-0 size-2 rounded-full border ring-2 ring-slate-950/60 border-(--cursor-color) bg-(--cursor-color) transform-[translate3d(var(--cursor-x,0px),var(--cursor-y,0px),0)_translate(-50%,-50%)] will-change-transform",
        props.smooth
          ? "transition-transform duration-180 linear motion-reduce:transition-none"
          : "transition-none",
        isSelf() && "opacity-45",
      )}
      style={style()}
    >
      {!props.isStatsHovered ? (
        <span
          class={clsx(
            "absolute top-1/2 flex -translate-y-1/2 items-center gap-1 whitespace-nowrap font-mono text-xxs tracking-wide uppercase",
            opensToLeft() ? "right-3" : "left-3",
          )}
        >
          <span class="text-slate-300/60">{isSelf() ? t("you") : cursorLabel()}</span>
          <span class="text-slate-100/84">{position()}</span>
        </span>
      ) : null}
    </div>
  );
}

export function CursorPresenceLayer(props: CursorPresenceLayerProps) {
  const cursorsByLabel = createMemo<Record<string, CursorState>>(() =>
    Object.fromEntries(props.cursors.map((cursor) => [cursor.label, cursor])),
  );
  const cursorLabels = createMemo(() => props.cursors.map((cursor) => cursor.label));

  return (
    <div class="pointer-events-none absolute inset-0 z-40 overflow-x-clip" aria-hidden="true">
      <For each={cursorLabels()}>
        {(cursorLabel) => {
          return (
            <CursorMarker
              cursor={() => cursorsByLabel()[cursorLabel]}
              isStatsHovered={props.isStatsHovered}
              smooth={!cursorsByLabel()[cursorLabel]?.isSelf}
            />
          );
        }}
      </For>
    </div>
  );
}
