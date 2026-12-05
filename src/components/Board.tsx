import { useEffect, useState } from "react";
import type React from "react";
import { Chessboard } from "react-chessboard";

type BoardProps = {
  fen: string;
  orientation?: "white" | "black";
};

/** Compute a square board size that fits both the available width and the
 *  height constrained by viewport (header + footer take ~250 px). */
function computeSize(): number {
  const vw = window.innerWidth;
  const vh = window.innerHeight - 250;
  return Math.min(vw, Math.max(0, vh), 560);
}

export function Board({ fen, orientation = "white" }: BoardProps) {
  const [size, setSize] = useState(0);

  // Listen for resize so the board stays square when the viewport changes.
  useEffect(() => {
    const onResize = () => setSize(computeSize());
    onResize();
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, []);

  if (size === 0) {
    // Server-render or first paint: unstyled placeholder.
    return (
      <div
        className="board"
        data-testid="board"
        aria-label="Chess board"
        role="region"
      >
        <Chessboard
          options={{
            id: "main-board",
            position: fen,
            boardOrientation: orientation,
            allowDragging: false,
          }}
        />
      </div>
    );
  }

  const boardStyle: React.CSSProperties = {
    width: `${size}px`,
    height: `${size}px`,
  };

  return (
    <div
      className="board"
      data-testid="board"
      aria-label="Chess board"
      role="region"
    >
      <Chessboard
        options={{
          id: "main-board",
          position: fen,
          boardOrientation: orientation,
          allowDragging: false,
          boardStyle,
        }}
      />
    </div>
  );
}
