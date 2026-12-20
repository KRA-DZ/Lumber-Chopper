// Shared by the carried stack and both ends of the transfer animation.
// Every inventory slot is visible; additional columns keep 82 logs on screen.
export function stackOffset(index, count) {
  const rows = Math.min(28,Math.max(8,Math.ceil(count/3))),
    columns = Math.ceil(Math.max(1, count) / rows);
  return {
    x: (Math.floor(index / rows) - (columns - 1) / 2) * 30,
    y: -18 - (index % rows) * Math.min(5, 48/(rows-1)),
  };
}
