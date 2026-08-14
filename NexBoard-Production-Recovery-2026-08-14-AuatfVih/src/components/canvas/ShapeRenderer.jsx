/**
 * ShapeRenderer — canonical shape path builder + React SVG renderer.
 * Each shape is stored as { x, y, w, h, shapeType, strokeColor, fillColor, strokeWidth }
 * (x,y,w,h instead of x1,y1,x2,y2 so resizing is trivial)
 */

export function buildShapePath(type, x, y, w, h) {
  // Ensure positive dimensions
  const X = Math.min(x, x + w), Y = Math.min(y, y + h);
  const W = Math.abs(w), H = Math.abs(h);
  const cx = X + W / 2, cy = Y + H / 2;
  const rx = W / 2, ry = H / 2;

  switch (type) {
    case "rect":
      return `M ${X} ${Y} H ${X+W} V ${Y+H} H ${X} Z`;

    case "roundrect": {
      const r = Math.min(16, W * 0.18, H * 0.18);
      return `M ${X+r} ${Y} H ${X+W-r} Q ${X+W} ${Y} ${X+W} ${Y+r} V ${Y+H-r} Q ${X+W} ${Y+H} ${X+W-r} ${Y+H} H ${X+r} Q ${X} ${Y+H} ${X} ${Y+H-r} V ${Y+r} Q ${X} ${Y} ${X+r} ${Y} Z`;
    }

    case "ellipse":
      // Proper SVG arc for full ellipse
      return `M ${cx-rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx+rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx-rx} ${cy} Z`;

    case "circle": {
      const r2 = Math.min(rx, ry);
      return `M ${cx-r2} ${cy} A ${r2} ${r2} 0 1 0 ${cx+r2} ${cy} A ${r2} ${r2} 0 1 0 ${cx-r2} ${cy} Z`;
    }

    case "line":
      // Directional: x,y is the drag start point, w/h can be negative
      return `M ${x} ${y} L ${x+w} ${y+h}`;

    case "arrow": {
      // Directional: starts at drag point, arrowhead at release point
      const dx = w, dy = h;
      const len = Math.sqrt(dx*dx + dy*dy) || 1;
      const ux = dx/len, uy = dy/len;
      const al = Math.min(24, len * 0.3);
      const aw = al * 0.45;
      const ex = x+w, ey = y+h;
      const p1 = [ex - al*ux + aw*(-uy), ey - al*uy + aw*ux];
      const p2 = [ex - al*ux - aw*(-uy), ey - al*uy - aw*ux];
      return `M ${x} ${y} L ${ex} ${ey} M ${ex} ${ey} L ${p1[0]} ${p1[1]} M ${ex} ${ey} L ${p2[0]} ${p2[1]}`;
    }

    case "triangle":
      return `M ${cx} ${Y} L ${X+W} ${Y+H} L ${X} ${Y+H} Z`;

    case "righttriangle":
      return `M ${X} ${Y} L ${X+W} ${Y+H} L ${X} ${Y+H} Z`;

    case "diamond":
      return `M ${cx} ${Y} L ${X+W} ${cy} L ${cx} ${Y+H} L ${X} ${cy} Z`;

    case "star": {
      const pts = [];
      const or = Math.min(rx, ry), ir = or * 0.42;
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const r2 = i % 2 === 0 ? or : ir;
        pts.push(`${cx + r2*Math.cos(a)} ${cy + r2*Math.sin(a)}`);
      }
      return `M ${pts.join(" L ")} Z`;
    }

    case "hexagon": {
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 6;
        pts.push(`${cx + rx*Math.cos(a)} ${cy + ry*Math.sin(a)}`);
      }
      return `M ${pts.join(" L ")} Z`;
    }

    case "pentagon": {
      const pts = [];
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
        pts.push(`${cx + rx*Math.cos(a)} ${cy + ry*Math.sin(a)}`);
      }
      return `M ${pts.join(" L ")} Z`;
    }

    case "octagon": {
      const s = Math.min(W, H) * 0.25;
      return `M ${X+s} ${Y} H ${X+W-s} L ${X+W} ${Y+s} V ${Y+H-s} L ${X+W-s} ${Y+H} H ${X+s} L ${X} ${Y+H-s} V ${Y+s} Z`;
    }

    case "parallelogram":
      return `M ${X+W*0.22} ${Y} H ${X+W} L ${X+W-W*0.22} ${Y+H} H ${X} Z`;

    case "trapezoid":
      return `M ${X+W*0.18} ${Y} H ${X+W-W*0.18} L ${X+W} ${Y+H} H ${X} Z`;

    case "cross": {
      const tx = W * 0.3, ty = H * 0.3;
      return `M ${cx-tx/2} ${Y} H ${cx+tx/2} V ${cy-ty/2} H ${X+W} V ${cy+ty/2} H ${cx+tx/2} V ${Y+H} H ${cx-tx/2} V ${cy+ty/2} H ${X} V ${cy-ty/2} H ${cx-tx/2} Z`;
    }

    case "cloud": {
      // Approximate cloud with overlapping arcs
      const cr1 = W * 0.22, cr2 = W * 0.18, cr3 = W * 0.15;
      return [
        `M ${X + W*0.25} ${Y+H}`,
        `Q ${X} ${Y+H} ${X} ${cy}`,
        `Q ${X} ${Y+H*0.25} ${X+W*0.2} ${Y+H*0.3}`,
        `Q ${X+W*0.15} ${Y} ${cx-W*0.05} ${Y+H*0.15}`,
        `Q ${cx-W*0.1} ${Y} ${cx+W*0.1} ${Y+H*0.15}`,
        `Q ${X+W*0.75} ${Y} ${X+W*0.85} ${Y+H*0.28}`,
        `Q ${X+W} ${Y+H*0.25} ${X+W} ${cy}`,
        `Q ${X+W} ${Y+H} ${X+W*0.75} ${Y+H} Z`,
      ].join(" ");
    }

    case "speech": {
      const r2 = Math.min(12, W*0.1, H*0.1);
      const tailX = X + W*0.25;
      return [
        `M ${X+r2} ${Y}`,
        `H ${X+W-r2} Q ${X+W} ${Y} ${X+W} ${Y+r2}`,
        `V ${Y+H*0.7-r2} Q ${X+W} ${Y+H*0.7} ${X+W-r2} ${Y+H*0.7}`,
        `H ${tailX+W*0.12}`,
        `L ${tailX} ${Y+H}`,
        `L ${tailX-W*0.01} ${Y+H*0.7}`,
        `H ${X+r2} Q ${X} ${Y+H*0.7} ${X} ${Y+H*0.7-r2}`,
        `V ${Y+r2} Q ${X} ${Y} ${X+r2} ${Y} Z`,
      ].join(" ");
    }

    case "cylinder": {
      const ey2 = H * 0.18;
      return [
        `M ${X} ${Y+ey2}`,
        `Q ${X} ${Y} ${cx} ${Y} Q ${X+W} ${Y} ${X+W} ${Y+ey2}`,
        `V ${Y+H-ey2}`,
        `Q ${X+W} ${Y+H} ${cx} ${Y+H} Q ${X} ${Y+H} ${X} ${Y+H-ey2} Z`,
        `M ${X} ${Y+ey2} Q ${X} ${Y+ey2*2} ${cx} ${Y+ey2*2} Q ${X+W} ${Y+ey2*2} ${X+W} ${Y+ey2}`,
      ].join(" ");
    }

    case "heart": {
      const bx = cx - rx * 0.5, bx2 = cx + rx * 0.5;
      return [
        `M ${cx} ${Y+H*0.3}`,
        `C ${cx} ${Y} ${X} ${Y} ${X} ${Y+H*0.35}`,
        `C ${X} ${Y+H*0.65} ${cx} ${Y+H*0.85} ${cx} ${Y+H}`,
        `C ${cx} ${Y+H*0.85} ${X+W} ${Y+H*0.65} ${X+W} ${Y+H*0.35}`,
        `C ${X+W} ${Y} ${cx} ${Y} ${cx} ${Y+H*0.3} Z`,
      ].join(" ");
    }

    case "funnel":
      return `M ${X} ${Y} H ${X+W} L ${cx+W*0.18} ${cy} V ${Y+H} H ${cx-W*0.18} V ${cy} Z`;

    case "chevron":
      return `M ${X} ${Y} L ${X+W*0.75} ${Y} L ${X+W} ${cy} L ${X+W*0.75} ${Y+H} H ${X} L ${X+W*0.25} ${cy} Z`;

    case "doublearrow":
      return `M ${X} ${cy} L ${X+W*0.22} ${Y} L ${X+W*0.22} ${Y+H*0.3} H ${X+W-W*0.22} V ${Y} L ${X+W} ${cy} L ${X+W-W*0.22} ${Y+H} V ${Y+H*0.7} H ${X+W*0.22} V ${Y+H} Z`;

    case "bracket":
      return `M ${X+W*0.35} ${Y} H ${X} V ${Y+H} H ${X+W*0.35} M ${X+W-W*0.35} ${Y} H ${X+W} V ${Y+H} H ${X+W-W*0.35}`;

    case "process": {
      const rl = Math.min(W*0.12, 18);
      return `M ${X+rl} ${Y} H ${X+W-rl} Q ${X+W} ${Y} ${X+W} ${Y+H*0.5} Q ${X+W} ${Y+H} ${X+W-rl} ${Y+H} H ${X+rl} Q ${X} ${Y+H} ${X} ${Y+H*0.5} Q ${X} ${Y} ${X+rl} ${Y} Z`;
    }

    default:
      return `M ${X} ${Y} H ${X+W} V ${Y+H} H ${X} Z`;
  }
}

// Shape IDs used as toolbar tools
export const SHAPE_TOOLS = [
  "rect","roundrect","ellipse","circle","triangle","righttriangle",
  "diamond","star","pentagon","hexagon","octagon",
  "parallelogram","trapezoid","cross","cloud","speech",
  "cylinder","heart","funnel","chevron","doublearrow","bracket","process",
  "line","arrow",
];

// Minimal SVG icons for the compact grid (viewBox 0 0 24 24)
export const SHAPE_ICONS = {
  rect:          <rect x="3" y="5" width="18" height="14" rx="0" fill="none" stroke="currentColor" strokeWidth="1.8"/>,
  roundrect:     <rect x="3" y="5" width="18" height="14" rx="4" fill="none" stroke="currentColor" strokeWidth="1.8"/>,
  ellipse:       <ellipse cx="12" cy="12" rx="9" ry="6" fill="none" stroke="currentColor" strokeWidth="1.8"/>,
  circle:        <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.8"/>,
  triangle:      <polygon points="12,3 22,21 2,21" fill="none" stroke="currentColor" strokeWidth="1.8"/>,
  righttriangle: <polygon points="3,3 21,21 3,21" fill="none" stroke="currentColor" strokeWidth="1.8"/>,
  diamond:       <polygon points="12,2 22,12 12,22 2,12" fill="none" stroke="currentColor" strokeWidth="1.8"/>,
  star:          <polygon points="12,2 14.5,9.5 22,9.5 16,14 18.5,21.5 12,17 5.5,21.5 8,14 2,9.5 9.5,9.5" fill="none" stroke="currentColor" strokeWidth="1.5"/>,
  pentagon:      <polygon points="12,2 21.5,9 18,20 6,20 2.5,9" fill="none" stroke="currentColor" strokeWidth="1.8"/>,
  hexagon:       <polygon points="21,12 17.5,18.5 10.5,18.5 7,12 10.5,5.5 17.5,5.5" fill="none" stroke="currentColor" strokeWidth="1.8"/>,
  octagon:       <polygon points="8,2 16,2 22,8 22,16 16,22 8,22 2,16 2,8" fill="none" stroke="currentColor" strokeWidth="1.8"/>,
  parallelogram: <polygon points="6,5 22,5 18,19 2,19" fill="none" stroke="currentColor" strokeWidth="1.8"/>,
  trapezoid:     <polygon points="4,19 20,19 16.5,5 7.5,5" fill="none" stroke="currentColor" strokeWidth="1.8"/>,
  cross:         <><rect x="9.5" y="3" width="5" height="18" rx="1" fill="none" stroke="currentColor" strokeWidth="1.6"/><rect x="3" y="9.5" width="18" height="5" rx="1" fill="none" stroke="currentColor" strokeWidth="1.6"/></>,
  cloud:         <><path d="M7 19c-3 0-5-2-5-4.5C2 12 4 10.5 6 10.5 6 8 8 6 11 6c2.5 0 4.5 1.5 5 3.5C18 9 20.5 10.5 20.5 13c0 2.5-2 4-4.5 4H7Z" fill="none" stroke="currentColor" strokeWidth="1.5"/></>,
  speech:        <><path d="M4 4h16a1 1 0 011 1v9a1 1 0 01-1 1H9l-4 4V5a1 1 0 011-1Z" fill="none" stroke="currentColor" strokeWidth="1.5"/></>,
  cylinder:      <><ellipse cx="12" cy="7" rx="8" ry="3" fill="none" stroke="currentColor" strokeWidth="1.5"/><line x1="4" y1="7" x2="4" y2="17" stroke="currentColor" strokeWidth="1.5"/><line x1="20" y1="7" x2="20" y2="17" stroke="currentColor" strokeWidth="1.5"/><path d="M4 17c0 1.66 3.58 3 8 3s8-1.34 8-3" fill="none" stroke="currentColor" strokeWidth="1.5"/></>,
  heart:         <path d="M12 21C12 21 3 14 3 8.5 3 5.4 5.4 3 8.5 3c1.74 0 3.41.81 4.5 2.08C14.09 3.81 15.76 3 17.5 3 20.6 3 23 5.4 23 8.5 23 14 14 21 14 21" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/>,
  funnel:        <path d="M3 4h18l-7 8v7l-4-2v-5L3 4Z" fill="none" stroke="currentColor" strokeWidth="1.6"/>,
  chevron:       <polygon points="2,4 16,4 22,12 16,20 2,20 8,12" fill="none" stroke="currentColor" strokeWidth="1.8"/>,
  doublearrow:   <><path d="M5 12h14M14 7l5 5-5 5M10 7L5 12l5 5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></>,
  bracket:       <><path d="M8 4H4v16h4M16 4h4v16h-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></>,
  process:       <><rect x="3" y="6" width="18" height="12" rx="6" fill="none" stroke="currentColor" strokeWidth="1.8"/></>,
  line:          <line x1="3" y1="21" x2="21" y2="3" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>,
  arrow:         <><line x1="3" y1="12" x2="21" y2="12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/><polyline points="14,5 21,12 14,19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></>,
};