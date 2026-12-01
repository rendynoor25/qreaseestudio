import { buildScene } from 'openskp';

type Point = [number, number, number];
type Group = {vertices: Point[]; faces: [number, number, number][]; lookup: Map<string, number>};
type Primitive = {materialIndex: number; positions: ArrayLike<number>; indices: ArrayLike<number>};

const FILE_LIMIT=500*1024*1024;
const EDIT_LIMIT=800_000;
const TRIANGLE_BUDGETS=[16_000,12_000,8_000,5_000,2_500,1_000];

function area(primitive: Primitive, offset: number): number {
  const {positions,indices}=primitive;
  const a=indices[offset]*3,b=indices[offset+1]*3,c=indices[offset+2]*3;
  const ux=positions[b]-positions[a],uy=positions[b+1]-positions[a+1],uz=positions[b+2]-positions[a+2];
  const vx=positions[c]-positions[a],vy=positions[c+1]-positions[a+1],vz=positions[c+2]-positions[a+2];
  return .5*Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx);
}

/** Keep the largest visible surfaces so a detailed SKP fits one shared-room edit. */
export function importSkpWithStats(buffer: ArrayBuffer,fileName: string,maxObjects=200) {
  if (buffer.byteLength>FILE_LIMIT) throw new Error('File SKP melebihi batas 500 MB.');
  const scene = buildScene(buffer);
  if (scene.unreadRootEntities) throw new Error('Sebagian geometri SKP tidak terbaca; impor dibatalkan.');
  const primitives=(scene.surfacePrimitives||scene.glbPrimitives.filter(item=>!item.unpaintedBack)) as Primitive[];
  const areas: number[]=[];
  for (const primitive of primitives)
    for (let i=0;i<primitive.indices.length;i+=3) {
      const value=area(primitive,i);
      if (Number.isFinite(value)&&value>0) areas.push(value);
    }
  if (!areas.length) throw new Error('File SKP tidak berisi bidang yang bisa diimpor.');
  areas.sort((a,b)=>b-a);
  for (const budget of TRIANGLE_BUDGETS) {
    const threshold=areas[Math.min(budget,areas.length)-1];
    const groups=new Map<number,Group>();
    let retained=0;
    for (const primitive of primitives) {
      for (let i=0;i<primitive.indices.length;i+=3) {
        if (retained>=budget) break;
        if (area(primitive,i)<threshold) continue;
        const group=groups.get(primitive.materialIndex)||{vertices:[],faces:[],lookup:new Map()};
        groups.set(primitive.materialIndex,group);
        const face: number[]=[];
        for (let corner=0;corner<3;corner++) {
          const source=primitive.indices[i+corner]*3;
          // OpenSKP is Y-up metres; Qreasee is Z-up. Quantize to one millimetre.
          const position: Point=[primitive.positions[source],-primitive.positions[source+2],
            primitive.positions[source+1]].map(value=>Math.round(value*1000)/1000) as Point;
          if (!position.every(Number.isFinite)) throw new Error('Koordinat SKP tidak valid.');
          const key=position.join(',');
          let index=group.lookup.get(key);
          if (index===undefined) {
            index=group.vertices.length;
            group.vertices.push(position);
            group.lookup.set(key,index);
          }
          face.push(index);
        }
        if (new Set(face).size===3) {
          group.faces.push(face as [number,number,number]);
          retained++;
        }
      }
      if (retained>=budget) break;
    }
    const name=(fileName.replace(/\.skp$/i,'').trim()||'Model SketchUp').slice(0,55);
    const groupId=crypto.randomUUID();
    const objects: QreaseeObject[]=[];
    for (const [materialIndex,geometry] of groups) {
      if (!geometry.faces.length) continue;
      const min: Point=[Infinity,Infinity,Infinity],max: Point=[-Infinity,-Infinity,-Infinity];
      for (const point of geometry.vertices)
        for (let axis=0;axis<3;axis++) {
          min[axis]=Math.min(min[axis],point[axis]);
          max[axis]=Math.max(max[axis],point[axis]);
        }
      const center: Point=[0,1,2].map(axis=>(min[axis]+max[axis])/2) as Point;
      const material=scene.gltfMaterials[materialIndex] as
        {pbrMetallicRoughness?:{baseColorFactor?:number[]}}|undefined;
      const factor=material?.pbrMetallicRoughness?.baseColorFactor||[.76,.71,.64];
      const color='#'+factor.slice(0,3).map(value=>Math.round(Math.max(0,Math.min(1,value))*255)
        .toString(16).padStart(2,'0')).join('');
      objects.push({id:crypto.randomUUID(),name:`${name} · ${objects.length+1}`.slice(0,64),
        shape:'mesh',x:center[0],y:center[1],z:center[2],width:max[0]-min[0],
        depth:max[1]-min[1],height:max[2]-min[2],rotation:0,color,hide_edges:true,
        container:{id:groupId,name,definition:null,slot:null},
        geometry:{vertices:geometry.vertices.map(point=>[
          point[0]-center[0],point[1]-center[1],point[2]-center[2]]),faces:geometry.faces}});
    }
    if (objects.length<=maxObjects && new TextEncoder().encode(JSON.stringify({
      type:'batch',before:[],after:objects})).length<=EDIT_LIMIT)
      return {objects,sourceTriangles:areas.length,importedTriangles:retained};
  }
  throw new Error('Model SKP memiliki terlalu banyak material untuk ruang ini. Coba impor ke proyek kosong.');
}

export function importSkp(buffer: ArrayBuffer,fileName: string): QreaseeObject[] {
  return importSkpWithStats(buffer,fileName).objects;
}
