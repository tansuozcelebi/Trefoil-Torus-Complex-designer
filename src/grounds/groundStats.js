// Vertex and face totals of the visible surfaces of a ground (a mesh or a
// group). Line overlays such as the funnel's guide lines are not surfaces.
export function getGroundStats(root){
  if (!root) return null;
  let vertices = 0, faces = 0;
  root.traverse(o => {
    const pos = o.isMesh && o.geometry?.attributes?.position;
    if (!pos) return;
    vertices += pos.count;
    faces += Math.floor((o.geometry.index ? o.geometry.index.count : pos.count) / 3);
  });
  return { vertices, faces };
}
