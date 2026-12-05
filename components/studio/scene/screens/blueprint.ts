import { CanvasTexture, type MeshBasicMaterial } from 'three';
import type { ScreenId, StudioTarget } from '../types';
import { blueprintRows } from './blueprint-data';
import { layer } from './paint';

const ink = '#ffc88a';
const cream = '#ffe7c4';
const quiet = '#d8b98f';
const headings = { studio: 'DISSERTATION AND RESEARCH', dissertation: 'RETRIEVAL & INFERENCE', copilot: 'APPLICATION COPILOT', typeforge: 'TYPEFORGE' };

export function drawBlueprint(ctx: CanvasRenderingContext2D, id: ScreenId, family: string) {
  const { width, height } = ctx.canvas;
  const word = (value: string, x: number, y: number, size: number, color = cream, spacing = 0, centred = false, weight = 400) => {
    ctx.font = `${weight} ${size}px ${family}`;
    ctx.fillStyle = color;
    ctx.letterSpacing = spacing + 'px';
    ctx.textAlign = centred ? 'center' : 'left';
    ctx.fillText(value, x, y);
  };
  function line(points: readonly number[], arrow = false, dashed = false) {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.strokeStyle = ink; ctx.lineWidth = 1.6;
    ctx.setLineDash(dashed ? [5, 4] : []); ctx.stroke(); ctx.setLineDash([]);
    if (!arrow) return;
    const end = points.length - 2, x = points[end], y = points[end + 1];
    const angle = Math.atan2(y - points[end - 1], x - points[end - 2]);
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(-10, -5); ctx.lineTo(-10, 5); ctx.closePath();
    ctx.fillStyle = ink; ctx.fill(); ctx.restore();
  }
  function node(x: number, y: number, w: number, h: number, label: string, sub = '', size = 15) {
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 3);
    ctx.fillStyle = 'rgba(255,185,104,.07)'; ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 1.6; ctx.stroke();
    word(label, x + w / 2, y + h / 2 + (sub ? -3 : 5), size, cream, .6, true, 500);
    if (sub) word(sub, x + w / 2, y + h / 2 + 15, 12, quiet, 0, true);
  }
  ctx.fillStyle = '#15110d'; ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = 'rgba(255,185,104,.07)';
  for (let x = 0; x < width; x += 24) ctx.fillRect(x, 0, 1, height);
  for (let y = 0; y < height; y += 24) ctx.fillRect(0, y, width, 1);
  word(headings[id], 30, 38, 17, ink, 1, false, 500);
  ctx.fillStyle = 'rgba(255,200,138,.5)'; ctx.fillRect(30, 58, width - 60, 1);
  if (id === 'studio') {
    node(30,96,206,64,'RESEARCH LOG','Owen’s lines, newest first'); line([236,128,282,128],true);
    node(284,96,206,64,'SITE SOURCES','the published account');
    line([490,128,512,128,512,100,536,100],true); line([512,128,512,170,536,170],true);
    node(538,78,200,44,'THIS SCREEN'); node(538,148,200,44,'ASK');
  } else if (id === 'dissertation') {
    line([86,104,86,80,534,80,534,102],true,true); word('PLAIN',300,73,12,quiet,.8);
    node(30,104,112,44,'QUESTION','',14); line([142,126,168,126],true);
    node(170,104,136,44,'TF-IDF','',14); line([306,126,332,126],true);
    node(334,104,128,44,'PARAGRAPHS','',14); line([462,126,488,126],true);
    node(490,104,88,44,'QWEN','',14); line([578,126,600,126],true); node(602,104,136,44,'ANSWER','',14);
    word('WITH RETRIEVAL',174,172,12,quiet,.8); line([670,148,670,190],true);
    ['REQUIRED FACTS','UNSUPPORTED CLAIMS','CITATION SUPPORT','ABSTENTION'].forEach((s,i) => node(30+i*179,194,168,36,s,'',12));
  } else if (id === 'copilot') {
    node(30,92,200,48,'RETRIEVAL','finds the evidence',14); line([130,140,130,172],true);
    node(30,174,200,48,'DRAFTING','cites what it used',14); line([130,222,130,254],true);
    node(30,256,200,48,'HUMAN REVIEW','a person decides',14); line([246,92,256,92,256,304,246,304]);
    ['DURABLE','JOBS','EXPLICIT','JOB STATE','IDEMPOTENCY'].forEach((s,i) => word(s,266,150+i*22+(i>1?14:0)+(i>3?14:0),12.5,cream,.6));
  } else {
    node(30,92,240,52,'PYTHON BENCHMARK','baseline against candidate',14); line([150,144,150,174],true);
    node(30,176,240,44,'VERSIONED MODEL','',14); line([150,220,150,250],true);
    node(30,252,240,44,'BROWSER INFERENCE','',14); line([150,296,150,326],true); node(30,328,240,44,'ON-DEVICE STORAGE','',14);
  }
  const start = {studio:262, dissertation:284, copilot:372, typeforge:412}[id];
  blueprintRows[id].forEach(([key,value], i) => {
    const y = start + i * 30;
    word(key,30,y,13,'#c9a36f',.8); word(value,width === 400 ? 116 : 134,y,13.5);
    ctx.fillStyle = 'rgba(255,200,138,.18)'; ctx.fillRect(30,y+10,width-30,1);
  });
}

export function createBlueprintFaces(host: HTMLElement, targets: readonly StudioTarget[], wake: () => void) {
  const doc = host.ownerDocument;
  const family = doc.defaultView!.getComputedStyle(host).getPropertyValue('--font-plex-mono').trim() || 'monospace';
  const faces = targets.map(({ id, surface }) => {
    const material = surface.material as MeshBasicMaterial;
    const loop = material.map as CanvasTexture<HTMLCanvasElement>;
    const context = layer(doc, loop.image.width, loop.image.height, true);
    const drawing = new CanvasTexture(context.canvas);
    drawing.colorSpace = loop.colorSpace; drawing.anisotropy = loop.anisotropy;
    return { id, material, loop, context, drawing };
  });
  let active = false;
  function repaint() {
    for (const face of faces) {
      drawBlueprint(face.context, face.id, family);
      face.drawing.needsUpdate = true;
    }
    if (active) wake();
  }
  repaint();
  const loaded = (event: FontFaceSetLoadEvent) => {
    if (event.fontfaces.some(font => family.includes(font.family.replace(/['"]/g, '')))) repaint();
  };
  doc.fonts.addEventListener('loadingdone', loaded);
  return {
    show(on: boolean) {
      if (on === active) return;
      active = on;
      for (const face of faces) face.material.map = on ? face.drawing : face.loop;
    },
    dispose() {
      doc.fonts.removeEventListener('loadingdone', loaded);
      for (const face of faces) { face.material.map = face.loop; face.drawing.dispose(); }
    },
  };
}
