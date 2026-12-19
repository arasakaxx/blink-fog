// Eye openness from the SDK's face landmarks (478-point face mesh numbering).
// Returns lid gap divided by eye width, so it does not depend on how far away the face is.
const EYES = {
  right: { corners: [33, 133], lids: [[160, 144], [159, 145], [158, 153]] },
  left: { corners: [362, 263], lids: [[385, 380], [386, 374], [387, 373]] },
};
const USED_POINTS = [...new Set(Object.values(EYES).flatMap((e) => [...e.corners, ...e.lids.flat()]))];

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function eyeOpenness(points, eye) {
  const e = EYES[eye];
  const width = dist(points[e.corners[0]], points[e.corners[1]]);
  if (!(width > 0)) return null;
  const gap = e.lids.reduce((sum, [u, l]) => sum + dist(points[u], points[l]), 0) / e.lids.length;
  return gap / width;
}

function openness(points) {
  if (!points || points.length < 388) return null;
  const r = eyeOpenness(points, 'right');
  const l = eyeOpenness(points, 'left');
  if (r == null || l == null) return null;
  return (r + l) / 2;
}

module.exports = { openness, eyeOpenness, EYES, USED_POINTS };
