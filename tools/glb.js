const fs=require('fs');
exports.load=f=>{const b=fs.readFileSync(f),n=b.readUInt32LE(12),j=JSON.parse(b.slice(20,20+n).toString('utf8')),B=b.slice(28+n);
 const S={SCALAR:1,VEC2:2,VEC3:3,VEC4:4},C={5120:[1,'readInt8'],5121:[1,'readUInt8'],5122:[2,'readInt16LE'],5123:[2,'readUInt16LE'],5125:[4,'readUInt32LE'],5126:[4,'readFloatLE']};
 const acc=i=>{const a=j.accessors[i],v=j.bufferViews[a.bufferView],[z,r]=C[a.componentType],k=S[a.type],st=v.byteStride||z*k,o=(v.byteOffset||0)+(a.byteOffset||0),O=new Float64Array(a.count*k);for(let q=0;q<a.count;q++)for(let c=0;c<k;c++)O[q*k+c]=B[r](o+q*st+c*z);return O;};
 const mul=(a,c)=>{const r=Array(16).fill(0);for(let i=0;i<4;i++)for(let k=0;k<4;k++)for(let l=0;l<4;l++)r[i*4+k]+=c[i*4+l]*a[l*4+k];return r;};
 const loc=x=>{if(x.matrix)return x.matrix;const [X,Y,Z,W]=x.rotation||[0,0,0,1],s=x.scale||[1,1,1],t=x.translation||[0,0,0];return[(1-2*(Y*Y+Z*Z))*s[0],2*(X*Y+W*Z)*s[0],2*(X*Z-W*Y)*s[0],0,2*(X*Y-W*Z)*s[1],(1-2*(X*X+Z*Z))*s[1],2*(Y*Z+W*X)*s[1],0,2*(X*Z+W*Y)*s[2],2*(Y*Z-W*X)*s[2],(1-2*(X*X+Y*Y))*s[2],0,...t,1];};
 const out=[];const go=(i,m)=>{const x=j.nodes[i],w=mul(m,loc(x));if(x.mesh!=null)for(const p of j.meshes[x.mesh].primitives){const P=acc(p.attributes.POSITION),I=p.indices!=null?acc(p.indices):P.map?Float64Array.from({length:P.length/3},(_,q)=>q):0;const V=new Float64Array(P.length);for(let q=0;q<P.length;q+=3)for(let k=0;k<3;k++)V[q+k]=w[k]*P[q]+w[4+k]*P[q+1]+w[8+k]*P[q+2]+w[12+k];
  const M=j.materials&&j.materials[p.material];out.push({node:x.name.trim(),mode:p.mode??4,mat:M?M.name:'',col:M?(M.pbrMetallicRoughness||{}).baseColorFactor:null,V,I});}(x.children||[]).forEach(c=>go(c,w));};
 j.scenes[j.scene||0].nodes.forEach(i=>go(i,[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]));return out;};
exports.comps=p=>{ // 연결된 덩어리로 나누기(좌표 용접)
 const key=new Map(),id=[];for(let i=0;i<p.V.length;i+=3){const k=Math.round(p.V[i]*100)+','+Math.round(p.V[i+1]*100)+','+Math.round(p.V[i+2]*100);if(!key.has(k))key.set(k,key.size);id.push(key.get(k));}
 const f=[...Array(key.size).keys()],g=a=>{while(f[a]!==a)a=f[a]=f[f[a]];return a;};for(let t=0;t<p.I.length;t+=3){f[g(id[p.I[t]])]=g(id[p.I[t+1]]);f[g(id[p.I[t+1]])]=g(id[p.I[t+2]]);}
 const R=new Map();for(let t=0;t<p.I.length;t+=3){const r=g(id[p.I[t]]);if(!R.has(r))R.set(r,{n:0,mn:[1e9,1e9,1e9],mx:[-1e9,-1e9,-1e9],tris:[]});const c=R.get(r);c.n++;c.tris.push(t);for(let q=0;q<3;q++)for(let k=0;k<3;k++){const v=p.V[p.I[t+q]*3+k];c.mn[k]=Math.min(c.mn[k],v);c.mx[k]=Math.max(c.mx[k],v);}}
 return [...R.values()];};
