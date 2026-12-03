import * as THREE from 'three';
import './style.css';

const $ = (id) => document.getElementById(id);
const game = $('game');
const statusEl = $('status');
const help = $('help');
const toastEl = $('toast');
const targetLabel = $('target-label');
const isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9bc8e4);
scene.fog = new THREE.Fog(0x9bc8e4, 24, 76);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 120);
camera.rotation.order = 'YXZ';
const renderer = new THREE.WebGLRenderer({antialias:!isTouch, powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
game.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xdff1ff, 0x63734d, 2.0));
const sun = new THREE.DirectionalLight(0xfff0cf, 2.1);
sun.position.set(-25, 45, 20); sun.castShadow = true;
sun.shadow.mapSize.set(1024,1024); sun.shadow.camera.left=-35;sun.shadow.camera.right=35;sun.shadow.camera.top=35;sun.shadow.camera.bottom=-35;
scene.add(sun);

const materials = [
  new THREE.MeshStandardMaterial({color:0x65a943,roughness:1}),
  new THREE.MeshStandardMaterial({color:0x90603b,roughness:1}),
  new THREE.MeshStandardMaterial({color:0x858b8e,roughness:1}),
];
const blockGeo = new THREE.BoxGeometry(1,1,1);
const blocks = new Map();
const key = (x,y,z)=>`${x},${y},${z}`;
const parseKey = k=>k.split(',').map(Number);
const worldRadius = 24;
const worldMin = -worldRadius, worldMax = worldRadius;
const hash = (x,z)=>{let n=Math.sin(x*127.1+z*311.7)*43758.5453;return n-Math.floor(n)};
function smoothNoise(x,z){
  const ix=Math.floor(x),iz=Math.floor(z),fx=x-ix,fz=z-iz;
  const u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz);
  const a=hash(ix,iz),b=hash(ix+1,iz),c=hash(ix,iz+1),d=hash(ix+1,iz+1);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(a,b,u),THREE.MathUtils.lerp(c,d,u),v);
}
function heightAt(x,z){return Math.floor(3+smoothNoise(x*.09,z*.09)*4+Math.sin(x*.17)*.7+Math.cos(z*.13)*.6);}
for(let x=worldMin;x<=worldMax;x++)for(let z=worldMin;z<=worldMax;z++){
  const h=heightAt(x,z);
  for(let y=0;y<=h;y++) blocks.set(key(x,y,z), y===h?0:(y>=h-2?1:2));
}
function blockAt(x,y,z){return blocks.get(key(x,y,z));}
let meshes=[];
function rebuildWorld(){
  for(const m of meshes){scene.remove(m);m.dispose?.();}
  meshes=[];
  const grouped=[[],[],[]];
  for(const [k,type] of blocks){const [x,y,z]=parseKey(k);grouped[type].push([x,y,z]);}
  grouped.forEach((positions,type)=>{
    if(!positions.length)return;
    const mesh=new THREE.InstancedMesh(blockGeo,materials[type],positions.length);
    mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.positions=positions;
    const dummy=new THREE.Object3D();
    positions.forEach(([x,y,z],i)=>{dummy.position.set(x,y,z);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
    mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();scene.add(mesh);meshes.push(mesh);
  });
}
rebuildWorld();

const player={x:0,z:0,y:heightAt(0,0)+.501,vy:0,onGround:false};
const eyeHeight=1.62, radius=.32, playerHeight=1.8;
let yaw=0,pitch=0,locked=false,started=false,selected=0;
const keys=Object.create(null), raycaster=new THREE.Raycaster();
raycaster.far=6;
const outline=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.012,1.012,1.012)),new THREE.LineBasicMaterial({color:0x101010,depthTest:true}));
outline.visible=false;outline.material.depthTest=true;scene.add(outline);
let target=null;

function showToast(text){toastEl.textContent=text;toastEl.classList.add('show');clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>toastEl.classList.remove('show'),1500);}
function updateStatus(){statusEl.textContent=`X ${Math.round(player.x)} · Y ${Math.round(player.y)} · Z ${Math.round(player.z)}`;}
function setSelected(n){selected=(n+3)%3;document.querySelectorAll('.slot').forEach((el,i)=>el.classList.toggle('active',i===selected));}
document.querySelectorAll('.slot').forEach(el=>el.addEventListener('click',()=>setSelected(Number(el.dataset.slot))));
window.addEventListener('keydown',e=>{keys[e.code]=true;if(['Space','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault();if(e.code==='Digit1'||e.code==='Digit2'||e.code==='Digit3')setSelected(Number(e.code.slice(-1))-1);if(e.code==='Space'&&player.onGround)player.vy=8;});
window.addEventListener('keyup',e=>keys[e.code]=false);
function requestLock(){if(!isTouch&&renderer.domElement.requestPointerLock)renderer.domElement.requestPointerLock();}
document.addEventListener('pointerlockchange',()=>{locked=document.pointerLockElement===renderer.domElement;if(started&&!isTouch)help.style.display=locked?'none':'flex';});
$('start-button').addEventListener('click',()=>{started=true;help.style.display='none';if(!isTouch)requestLock();else showToast('Используй джойстик для движения');});
renderer.domElement.addEventListener('click',()=>{if(started&&!isTouch&&!locked)requestLock();});
document.addEventListener('mousemove',e=>{if(!locked)return;yaw-=e.movementX*.0022;pitch-=e.movementY*.0022;pitch=THREE.MathUtils.clamp(pitch,-1.48,1.48);});
renderer.domElement.addEventListener('contextmenu',e=>e.preventDefault());

function solidAt(x,y,z){return blocks.has(key(Math.floor(x),Math.floor(y),Math.floor(z)));}
function collides(px,py,pz){
  const minX=Math.floor(px-radius+.5),maxX=Math.floor(px+radius+.5),minY=Math.floor(py+.5),maxY=Math.floor(py+playerHeight+.5),minZ=Math.floor(pz-radius+.5),maxZ=Math.floor(pz+radius+.5);
  for(let x=minX;x<=maxX;x++)for(let y=minY;y<=maxY;y++)for(let z=minZ;z<=maxZ;z++)if(solidAt(x,y,z))return true;
  return false;
}
function updatePlayer(dt){
  const forward=(keys.KeyW?1:0)-(keys.KeyS?1:0) - joyY;
  const strafe=(keys.KeyD?1:0)-(keys.KeyA?1:0) + joyX;
  let f=forward,s=strafe;const len=Math.hypot(f,s);if(len>1){f/=len;s/=len;}
  const speed=5.2;
  const dx=(Math.sin(yaw)*f+Math.cos(yaw)*s)*speed*dt;
  const dz=(-Math.cos(yaw)*f+Math.sin(yaw)*s)*speed*dt;
  if(!collides(player.x+dx,player.y,player.z))player.x+=dx;
  if(!collides(player.x,player.y,player.z+dz))player.z+=dz;
  player.vy-=22*dt;
  const nextY=player.y+player.vy*dt;
  if(!collides(player.x,nextY,player.z)){player.y=nextY;player.onGround=false;}
  else if(player.vy<0){player.vy=0;player.onGround=true;player.y=Math.max(player.y,Math.floor(player.y)+.001);}
  else player.vy=0;
  if(player.y< -8){player.x=0;player.z=0;player.y=heightAt(0,0)+.5;player.vy=0;}
  camera.position.set(player.x,player.y+eyeHeight,player.z);camera.rotation.set(pitch,yaw,0);
}

function updateTarget(){
  raycaster.setFromCamera(new THREE.Vector2(0,0),camera);
  const hits=raycaster.intersectObjects(meshes,false);
  if(!hits.length||hits[0].distance>5.5){target=null;outline.visible=false;targetLabel.classList.remove('visible');return;}
  const hit=hits[0],pos=hit.object.userData.positions[hit.instanceId];
  if(!pos){target=null;outline.visible=false;return;}
  const normal=hit.face.normal.clone().transformDirection(hit.object.matrixWorld).round();
  target={pos,normal};
  outline.position.set(pos[0],pos[1],pos[2]);outline.visible=true;targetLabel.classList.add('visible');
}
function rebuildAfterEdit(){rebuildWorld();}
function breakBlock(){
  if(!target)return;
  const [x,y,z]=target.pos;if(y<=0){showToast('Нижний слой нельзя разрушить');return;}
  blocks.delete(key(x,y,z));rebuildAfterEdit();target=null;showToast('Блок разрушен');
}
function placeBlock(){
  if(!target)return;
  const [x,y,z]=target.pos,n=target.normal;
  const p=[x+n.x,y+n.y,z+n.z];
  if(blocks.has(key(...p)))return;
  const px=Math.floor(player.x),py=Math.floor(player.y),pz=Math.floor(player.z);
  if(p[0]>=px-radius&&p[0]<=px+radius&&p[2]>=pz-radius&&p[2]<=pz+radius&&p[1]>=py&&p[1]<=py+playerHeight){showToast('Нельзя поставить блок внутри игрока');return;}
  blocks.set(key(...p),selected);rebuildAfterEdit();showToast('Блок установлен');
}
document.addEventListener('mousedown',e=>{if(!locked)return;if(e.button===0)breakBlock();if(e.button===2)placeBlock();});

let joyX=0,joyY=0,stickPointer=null;
const stick=$('stick'),knob=$('stick-knob');
function moveStick(e){const r=stick.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;let dx=e.clientX-cx,dy=e.clientY-cy;const max=35,len=Math.hypot(dx,dy);if(len>max){dx=dx/len*max;dy=dy/len*max;}joyX=dx/max;joyY=dy/max;knob.style.transform=`translate(${dx}px,${dy}px)`;}
stick.addEventListener('pointerdown',e=>{stickPointer=e.pointerId;stick.setPointerCapture(e.pointerId);moveStick(e);});
stick.addEventListener('pointermove',e=>{if(e.pointerId===stickPointer)moveStick(e);});
function releaseStick(){stickPointer=null;joyX=joyY=0;knob.style.transform='translate(0,0)';}
stick.addEventListener('pointerup',releaseStick);stick.addEventListener('pointercancel',releaseStick);
$('jump').addEventListener('pointerdown',e=>{e.preventDefault();if(player.onGround)player.vy=8;});
$('break').addEventListener('pointerdown',e=>{e.preventDefault();breakBlock();});
$('place').addEventListener('pointerdown',e=>{e.preventDefault();placeBlock();});
let touchLook=null;
renderer.domElement.addEventListener('pointerdown',e=>{if(!isTouch||e.clientX<innerWidth*.35)return;touchLook={id:e.pointerId,x:e.clientX,y:e.clientY};});
renderer.domElement.addEventListener('pointermove',e=>{if(!touchLook||e.pointerId!==touchLook.id)return;const dx=e.clientX-touchLook.x,dy=e.clientY-touchLook.y;yaw-=dx*.006;pitch=THREE.MathUtils.clamp(pitch-dy*.006,-1.48,1.48);touchLook.x=e.clientX;touchLook.y=e.clientY;});
renderer.domElement.addEventListener('pointerup',e=>{if(touchLook&&e.pointerId===touchLook.id)touchLook=null;});
renderer.domElement.addEventListener('pointercancel',()=>touchLook=null);

let previous=performance.now();
function animate(now){
  requestAnimationFrame(animate);
  const dt=Math.min((now-previous)/1000,.04);previous=now;
  if(started){updatePlayer(dt);updateTarget();updateStatus();}
  renderer.render(scene,camera);
}
requestAnimationFrame(animate);
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
if(isTouch){$('help').querySelector('span').textContent='Джойстик — движение · Правая часть экрана — обзор';}
statusEl.textContent='Мир создан · 49 × 49';
if('serviceWorker' in navigator && import.meta.env.PROD){window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));}
