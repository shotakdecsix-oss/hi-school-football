// three.min.js の元。render/view3d.js が使う部分だけを three (r187) から取り出して圧縮した。
// 作り直し: npm i three esbuild の上で
//   npx esbuild render/vendor/three.entry.js --bundle --minify --format=esm --legal-comments=none --outfile=render/vendor/three.min.js
export { BoxGeometry, BufferGeometry, CanvasTexture, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide, Float32BufferAttribute, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, PlaneGeometry, RepeatWrapping, RingGeometry, SRGBColorSpace, Scene, SphereGeometry, Vector3, WebGLRenderer } from 'three';
