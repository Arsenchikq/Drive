// Dorozhny Zachet v8 — Clean High-Detail 3D Driving Simulator
// Split-Normal Lofted Car Bodies (Zero Shading Creases) + Real 3D Modeled CLS 63 AMG & Traffic Cars + Pure 3D Lush Leafy Trees
(function() {
  const LANES = [-4.5, -1.5, 1.5, 4.5];
  const ROAD_HALF_W = 6.5;

  // ==================== V8 BI-TURBO AUDIO ENGINE ====================
  class SoundEngine {
    constructor() {
      this.ctx = null; this.osc1 = null; this.osc2 = null; this.sub = null;
      this.gain = null; this.filter = null; this.running = false;
    }
    init() {
      if (this.ctx) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.osc1 = this.ctx.createOscillator();
        this.osc2 = this.ctx.createOscillator();
        this.sub = this.ctx.createOscillator();
        this.filter = this.ctx.createBiquadFilter();
        this.gain = this.ctx.createGain();
        this.osc1.type = 'sawtooth';
        this.osc2.type = 'triangle';
        this.sub.type = 'sine';
        this.filter.type = 'lowpass';
        this.filter.frequency.value = 310;
        this.filter.Q.value = 2.1;
        this.gain.gain.value = 0;

        const g2 = this.ctx.createGain(); g2.gain.value = 0.52;
        const gSub = this.ctx.createGain(); gSub.gain.value = 0.72;
        this.osc1.connect(this.filter);
        this.osc2.connect(g2); g2.connect(this.filter);
        this.sub.connect(gSub); gSub.connect(this.filter);
        this.filter.connect(this.gain);
        this.gain.connect(this.ctx.destination);
        this.osc1.start(); this.osc2.start(); this.sub.start();
        this.running = true;
      } catch(e) {}
    }
    updateEngine(speedKmh, gas, enabled, volume) {
      if (!this.running || !this.ctx) return Math.min(1, speedKmh / 140);
      if (this.ctx.state === 'suspended' && enabled) this.ctx.resume().catch(()=>{});
      const gearSpeeds = [0, 32, 62, 92, 122, 155, 195];
      let gIdx = 0;
      for (let i = 1; i < gearSpeeds.length; i++) if (speedKmh >= gearSpeeds[i]) gIdx = i;
      const gMin = gearSpeeds[gIdx], gMax = gearSpeeds[gIdx + 1] || 220;
      const rpmRatio = Math.max(0.12, Math.min(1, (speedKmh - gMin * 0.65) / Math.max(25, gMax - gMin * 0.65)));
      const baseFreq = 44 + rpmRatio * 96 + (gas ? 14 : 0);
      const targetGain = enabled ? Math.min(0.12, (0.03 + rpmRatio * 0.06 + (gas ? 0.02 : 0)) * volume) : 0;
      const t = this.ctx.currentTime;
      this.osc1.frequency.setTargetAtTime(baseFreq, t, 0.07);
      this.osc2.frequency.setTargetAtTime(baseFreq * 1.498, t, 0.07);
      this.sub.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.07);
      this.filter.frequency.setTargetAtTime(210 + rpmRatio * 680 + (gas ? 240 : 0), t, 0.08);
      this.gain.gain.setTargetAtTime(targetGain, t, 0.07);
      return rpmRatio;
    }
    beep(freq, dur, type, vol) {
      if (!this.ctx) return;
      try {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = type || 'sine'; o.frequency.value = freq; g.gain.value = vol || 0.12;
        o.connect(g); g.connect(this.ctx.destination);
        o.start();
        g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
        o.stop(this.ctx.currentTime + dur);
      } catch(e) {}
    }
    horn(enabled, vol) {
      if (!enabled) return;
      this.init();
      this.beep(415, 0.28, 'sawtooth', 0.12 * vol);
      this.beep(523, 0.28, 'sawtooth', 0.10 * vol);
    }
    violation(enabled, vol) {
      if (!enabled) return;
      this.beep(220, 0.15, 'square', 0.11 * vol);
      setTimeout(() => this.beep(160, 0.22, 'square', 0.11 * vol), 140);
    }
    good(enabled, vol) {
      if (!enabled) return;
      this.beep(587, 0.11, 'triangle', 0.11 * vol);
      setTimeout(() => this.beep(880, 0.17, 'triangle', 0.11 * vol), 100);
    }
    stop() {
      if (this.gain && this.ctx) this.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }

  // ==================== SPLIT-NORMAL LOFTED AUTOMOTIVE BODY BUILDER ====================
  // Separates the smooth curved hull from the front & rear end-caps so normals NEVER warp across 90-deg edges!
  function stationToRing(s) {
    return [
      [-s.wBot * 0.78, s.yBot],                                                 // 0: underbody L
      [-s.wBot,        s.yBot + (s.yMid - s.yBot) * 0.34],                      // 1: lower rocker L
      [-s.wMid,        s.yMid],                                                 // 2: widest fender bulge L
      [-s.wBelt,       s.yBelt],                                                // 3: shoulder / beltline L
      [-(s.wBelt * 0.44 + s.wRoof * 0.56), (s.yBelt * 0.44 + s.yRoof * 0.56)],  // 4: sloped side glass L
      [-s.wRoof,       s.yRoof],                                                // 5: roof rail L
      [0,              s.yRoof + (s.crown || 0.04)],                            // 6: domed centerline
      [s.wRoof,        s.yRoof],                                                // 7: roof rail R
      [(s.wBelt * 0.44 + s.wRoof * 0.56),  (s.yBelt * 0.44 + s.yRoof * 0.56)],  // 8: sloped side glass R
      [s.wBelt,        s.yBelt],                                                // 9: shoulder / beltline R
      [s.wMid,         s.yMid],                                                 // 10: widest fender bulge R
      [s.wBot,         s.yBot + (s.yMid - s.yBot) * 0.34],                      // 11: lower rocker R
      [s.wBot * 0.78,  s.yBot]                                                  // 12: underbody R
    ];
  }

  function createCleanCarBodyGroup(THREE, stations, paintMat) {
    const grp = new THREE.Group();
    const RING_PTS = 13;
    const totalLen = stations[stations.length - 1].z - stations[0].z;
    const zStart = stations[0].z;

    // 1. Smooth Curved Body Hull (sides + hood + roof + trunk deck + floor)
    const hullPos = [], hullUvs = [], hullIdx = [];
    for (let si = 0; si < stations.length; si++) {
      const s = stations[si];
      const vCoord = (s.z - zStart) / Math.max(0.001, totalLen);
      const ring = stationToRing(s);
      for (let ri = 0; ri < RING_PTS; ri++) {
        hullPos.push(ring[ri][0], ring[ri][1], s.z);
        hullUvs.push(ri / (RING_PTS - 1), vCoord);
      }
    }
    for (let si = 0; si < stations.length - 1; si++) {
      const a0 = si * RING_PTS, b0 = (si + 1) * RING_PTS;
      for (let ri = 0; ri < RING_PTS - 1; ri++) {
        const p1 = a0 + ri, p2 = a0 + ri + 1, p3 = b0 + ri, p4 = b0 + ri + 1;
        hullIdx.push(p1, p3, p2, p2, p3, p4);
      }
      // Floor closure
      const f1 = a0 + 12, f2 = a0, f3 = b0 + 12, f4 = b0;
      hullIdx.push(f1, f3, f2, f2, f3, f4);
    }
    const hullGeo = new THREE.BufferGeometry();
    hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(hullPos, 3));
    hullGeo.setAttribute('uv', new THREE.Float32BufferAttribute(hullUvs, 2));
    hullGeo.setIndex(hullIdx);
    hullGeo.computeVertexNormals();
    const hullMesh = new THREE.Mesh(hullGeo, paintMat);
    hullMesh.castShadow = true; hullMesh.receiveShadow = true;
    grp.add(hullMesh);

    // 2. DEDICATED CRISP-NORMAL END CAPS (Separate vertices => ZERO dark diagonal creases on trunk or grille!)
    const buildDedicatedCap = (s, isRear) => {
      const ring = stationToRing(s);
      const pos = [], norm = [], idx = [];
      const nz = isRear ? 1 : -1;
      const cy = (s.yBot + s.yRoof) * 0.5;
      // Center vertex (index 0)
      pos.push(0, cy, s.z);
      norm.push(0, 0, nz);
      for (let ri = 0; ri < RING_PTS; ri++) {
        pos.push(ring[ri][0], ring[ri][1], s.z);
        // Gentle outward edge tilt for realistic subtle sculpted bevel
        const ex = ring[ri][0] * 0.10;
        const ey = (ring[ri][1] - cy) * 0.10;
        const len = Math.hypot(ex, ey, nz);
        norm.push(ex / len, ey / len, nz / len);
      }
      for (let ri = 0; ri < RING_PTS - 1; ri++) {
        if (isRear) idx.push(0, 1 + ri + 1, 1 + ri);
        else        idx.push(0, 1 + ri, 1 + ri + 1);
      }
      if (isRear) idx.push(0, 1 + 0, 1 + 12);
      else        idx.push(0, 1 + 12, 1 + 0);

      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
      g.setIndex(idx);
      const m = new THREE.Mesh(g, paintMat);
      m.castShadow = true; m.receiveShadow = true;
      return m;
    };

    grp.add(buildDedicatedCap(stations[0], false));
    grp.add(buildDedicatedCap(stations[stations.length - 1], true));
    return grp;
  }

  // CONFORMAL FLUSH AUTOMOTIVE GLASS (built directly from loft stations -> ZERO Z-fighting & ZERO wave clipping!)
  function createConformalGlassGeo(THREE, stations, sStart, sEnd, rStart, rEnd, offset, insetFrac) {
    const positions = [], uvs = [], indices = [];
    const rows = sEnd - sStart + 1;
    const cols = rEnd - rStart + 1;
    const inset = insetFrac || 0.88;

    for (let si = sStart; si <= sEnd; si++) {
      const s = stations[si];
      const ring = stationToRing(s);
      const tRow = (si - sStart) / Math.max(1, rows - 1);
      const zShift = (tRow === 0 ? 0.05 : (tRow === 1 ? -0.05 : 0));
      for (let ri = rStart; ri <= rEnd; ri++) {
        let x = ring[ri][0], y = ring[ri][1];
        const z = s.z + zShift;
        if (rStart === 5 && rEnd === 7) {
          x *= inset;
          y += offset;
        } else {
          x += Math.sign(x) * offset;
          y += (ri === rStart ? 0.032 : (ri === rEnd ? -0.032 : 0));
        }
        positions.push(x, y, z);
        uvs.push((ri - rStart) / Math.max(1, cols - 1), tRow);
      }
    }
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const p1 = r * cols + c, p2 = p1 + 1, p3 = (r + 1) * cols + c, p4 = p3 + 1;
        indices.push(p1, p3, p2, p2, p3, p4);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  // ==================== HIGH-RES PROCEDURAL PBR & BLOOM TEXTURES ====================

  function createGlowSpriteTex(THREE, innerHex, midHex) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 2, 64, 64, 62);
    gr.addColorStop(0.0, innerHex); gr.addColorStop(0.32, midHex); gr.addColorStop(1.0, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  function createSunsetEnvMap(THREE) {
    const makeFace = (kind) => {
      const c = document.createElement('canvas'); c.width = 256; c.height = 256;
      const g = c.getContext('2d');
      if (kind === 'top') {
        const gr = g.createLinearGradient(0, 0, 0, 256);
        gr.addColorStop(0, '#223658'); gr.addColorStop(0.55, '#726A88'); gr.addColorStop(1, '#F2A972');
        g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 12; i++) {
          g.fillStyle = i % 2 ? 'rgba(255,220,165,0.55)' : 'rgba(82,72,102,0.40)';
          g.beginPath(); g.ellipse(24 + i * 22, 42 + (i % 4) * 52, 58, 14, -0.15, 0, Math.PI * 2); g.fill();
        }
      } else if (kind === 'bottom') {
        g.fillStyle = '#2B2B32'; g.fillRect(0, 0, 256, 256);
      } else {
        const gr = g.createLinearGradient(0, 0, 0, 256);
        gr.addColorStop(0.0, '#25395C'); gr.addColorStop(0.34, '#706888');
        gr.addColorStop(0.48, '#F09A60'); gr.addColorStop(0.56, '#FFDBA0');
        gr.addColorStop(0.60, '#443E3B'); gr.addColorStop(1.0, '#222228');
        g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
      }
      return c;
    };
    const cube = new THREE.CubeTexture([
      makeFace('side'), makeFace('side'), makeFace('top'),
      makeFace('bottom'), makeFace('front'), makeFace('side')
    ]);
    cube.needsUpdate = true;
    return cube;
  }

  function createSunsetSkyTex(THREE) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
    const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0.0, '#1A2B4C'); bg.addColorStop(0.22, '#4A5278');
    bg.addColorStop(0.37, '#A86E78'); bg.addColorStop(0.47, '#F0965C');
    bg.addColorStop(0.52, '#FFE0A3'); bg.addColorStop(0.56, '#75625A');
    bg.addColorStop(1.0, '#22201E');
    g.fillStyle = bg; g.fillRect(0, 0, 1024, 512);

    const sun = g.createRadialGradient(512, 260, 10, 512, 260, 260);
    sun.addColorStop(0.0, 'rgba(255,254,235,1)'); sun.addColorStop(0.20, 'rgba(255,218,142,0.92)');
    sun.addColorStop(0.48, 'rgba(246,138,76,0.48)'); sun.addColorStop(1.0, 'rgba(246,138,76,0)');
    g.fillStyle = sun; g.fillRect(0, 0, 1024, 512);

    for (let i = 0; i < 64; i++) {
      const cx = (i * 83 + (i % 7) * 37) % 1024;
      const cy = 70 + (i * 27) % 175;
      const rw = 48 + (i * 23) % 118, rh = 9 + (i * 7) % 21;
      g.fillStyle = `rgba(255, ${188 + (i % 45)}, ${115 + (i % 45)}, 0.42)`;
      g.beginPath(); g.ellipse(cx, cy + rh * 0.34, rw * 0.96, rh * 0.72, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = `rgba(64, 56, 86, ${0.26 + (i % 3) * 0.09})`;
      g.beginPath(); g.ellipse(cx + 8, cy - rh * 0.16, rw, rh, 0, 0, Math.PI * 2); g.fill();
    }
    return new THREE.CanvasTexture(c);
  }

  // HIGH-DETAIL 512x512 SEAMLESS VOLUMETRIC FOLIAGE TEXTURE + BUMP MAP (for pure 3D lush trees with ZERO flat sticking-out fins!)
  function createRichCanopyTextures(THREE, variant) {
    const S = 512;
    const c = document.createElement('canvas'); c.width = S; c.height = S;
    const g = c.getContext('2d');
    const b = document.createElement('canvas'); b.width = S; b.height = S;
    const bg = b.getContext('2d');

    const palettes = [
      ['#15320F', '#1E4616', '#2B5E1E', '#3D7826', '#569632', '#7CB540'], // Deep Lush Poplar
      ['#1A3B14', '#27521C', '#386B24', '#4C862D', '#66A339', '#92C24A'], // Sunlit Emerald
      ['#1E3D16', '#2E541E', '#416B26', '#59822D', '#799938', '#A9B546']  // Warm Sunset Olive-Green
    ];
    const cols = palettes[variant % palettes.length];
    g.fillStyle = cols[0]; g.fillRect(0, 0, S, S);
    bg.fillStyle = '#303030'; bg.fillRect(0, 0, S, S);

    // Paint 2,400 dense overlapping crisp leaves (tiled seamlessly across edges!)
    for (let i = 0; i < 2400; i++) {
      const lx = Math.random() * S, ly = Math.random() * S;
      const rot = Math.random() * Math.PI * 2;
      const lw = 9 + Math.random() * 11, lh = 4.5 + Math.random() * 5.5;
      const cIdx = Math.floor(Math.pow(Math.random(), 0.85) * cols.length);
      const bVal = 70 + Math.floor((cIdx / (cols.length - 1)) * 175);

      const drawLeaf = (ox, oy) => {
        g.save(); g.translate(lx + ox, ly + oy); g.rotate(rot);
        g.fillStyle = cols[cIdx];
        g.beginPath(); g.moveTo(-lw, 0); g.quadraticCurveTo(0, -lh * 1.25, lw, 0); g.quadraticCurveTo(0, lh * 1.25, -lw, 0); g.closePath();
        g.fill();
        g.restore();

        bg.save(); bg.translate(lx + ox, ly + oy); bg.rotate(rot);
        bg.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
        bg.beginPath(); bg.ellipse(0, 0, lw * 0.85, lh * 0.85, 0, 0, Math.PI * 2); bg.fill();
        bg.restore();
      };
      drawLeaf(0, 0);
      if (lx < 24) drawLeaf(S, 0); else if (lx > S - 24) drawLeaf(-S, 0);
      if (ly < 24) drawLeaf(0, S); else if (ly > S - 24) drawLeaf(0, -S);
    }

    const map = new THREE.CanvasTexture(c);
    map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 2); map.anisotropy = 4;

    const bump = new THREE.CanvasTexture(b);
    bump.wrapS = THREE.RepeatWrapping; bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(2, 2);
    return { map, bump };
  }

  function createBarkTex(THREE) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#42362B'; g.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 110; i++) {
      g.fillStyle = i % 2 ? '#2B221A' : '#5C4D3D';
      g.fillRect(Math.random() * 128, Math.random() * 256, 2 + Math.random() * 5, 18 + Math.random() * 46);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function createAsphaltTextures(THREE) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
    const g = c.getContext('2d');
    g.fillStyle = '#2A2D35'; g.fillRect(0, 0, 1024, 1024);

    const shL = g.createLinearGradient(0, 0, 54, 0);
    shL.addColorStop(0, 'rgba(30,28,26,0.72)'); shL.addColorStop(1, 'rgba(30,28,26,0)');
    g.fillStyle = shL; g.fillRect(0, 0, 54, 1024);
    const shR = g.createLinearGradient(970, 0, 1024, 0);
    shR.addColorStop(0, 'rgba(30,28,26,0)'); shR.addColorStop(1, 'rgba(30,28,26,0.72)');
    g.fillStyle = shR; g.fillRect(970, 0, 54, 1024);

    [138, 388, 636, 886].forEach(lx => {
      const tr = g.createLinearGradient(lx - 66, 0, lx + 66, 0);
      tr.addColorStop(0, 'rgba(0,0,0,0)'); tr.addColorStop(0.28, 'rgba(14,16,22,0.44)');
      tr.addColorStop(0.5, 'rgba(255,220,185,0.05)'); tr.addColorStop(0.72, 'rgba(14,16,22,0.44)');
      tr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = tr; g.fillRect(lx - 66, 0, 132, 1024);
    });

    for (let i = 0; i < 24000; i++) {
      const v = 30 + Math.floor(Math.random() * 34);
      g.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
      g.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2);
    }

    g.fillStyle = 'rgba(240,244,252,0.90)';
    g.fillRect(24, 0, 12, 1024); g.fillRect(988, 0, 12, 1024);
    g.fillStyle = 'rgba(235,240,248,0.82)';
    for (let y = 0; y < 1024; y += 170) {
      g.fillRect(258, y, 9, 86); g.fillRect(507, y, 10, 86); g.fillRect(758, y, 9, 86);
    }

    const map = new THREE.CanvasTexture(c);
    map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(1, 32); map.anisotropy = 8;

    const b = document.createElement('canvas'); b.width = 256; b.height = 256;
    const bg = b.getContext('2d'); bg.fillStyle = '#808080'; bg.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 6000; i++) {
      const v = 90 + Math.floor(Math.random() * 80);
      bg.fillStyle = `rgb(${v},${v},${v})`; bg.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    const bump = new THREE.CanvasTexture(b);
    bump.wrapS = THREE.RepeatWrapping; bump.wrapT = THREE.RepeatWrapping; bump.repeat.set(4, 96);
    return { map, bump };
  }

  function createGrassGroundTex(THREE) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = '#3B4D2B'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 110; i++) {
      g.fillStyle = i % 3 === 0 ? 'rgba(42, 62, 28, 0.42)' : (i % 3 === 1 ? 'rgba(84, 96, 48, 0.32)' : 'rgba(92, 78, 56, 0.28)');
      g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 512, 24 + Math.random() * 55, 16 + Math.random() * 40, Math.random() * 3, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 14000; i++) {
      const p = Math.random();
      g.fillStyle = p < 0.35 ? '#2C3D1F' : (p < 0.70 ? '#4B6332' : '#65753C');
      g.fillRect(Math.random() * 512, Math.random() * 512, 2.5, 2.5);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(6, 44);
    return tex;
  }

  function createFenceTex(THREE, baseHex, darkHex, withBanner) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = baseHex; g.fillRect(0, 0, 256, 128);
    for (let x = 0; x < 256; x += 12) {
      g.fillStyle = darkHex; g.fillRect(x, 0, 4, 128);
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x + 4, 0, 2, 128);
    }
    const dirt = g.createLinearGradient(0, 96, 0, 128);
    dirt.addColorStop(0, 'rgba(45,42,32,0)'); dirt.addColorStop(1, 'rgba(38,34,26,0.52)');
    g.fillStyle = dirt; g.fillRect(0, 96, 256, 32);
    if (withBanner) {
      g.fillStyle = '#E06020'; g.fillRect(68, 28, 120, 56);
      g.strokeStyle = '#FFF'; g.lineWidth = 3; g.strokeRect(72, 32, 112, 48);
      g.fillStyle = '#FFF'; g.font = '900 13px sans-serif'; g.textAlign = 'center';
      g.fillText('АВТОСЕРВИС 24', 128, 54); g.font = '700 11px sans-serif'; g.fillText('ШИНОМОНТАЖ • СТО', 128, 70);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }

  function createApartmentTex(THREE) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = '#75767A'; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = 'rgba(35,38,44,0.45)'; g.lineWidth = 2;
    for (let x = 0; x <= 512; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
    for (let y = 0; y <= 512; y += 85) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 6; col++) {
        const wx = 22 + col * 80, wy = 24 + row * 94;
        const lit = ((row * 7 + col * 13) % 3 === 0);
        g.fillStyle = '#2B2E33'; g.fillRect(wx - 3, wy - 3, 52, 56);
        g.fillStyle = lit ? '#FFDC8F' : '#253142'; g.fillRect(wx, wy, 46, 50);
        g.strokeStyle = '#DCE2EA'; g.lineWidth = 2.5; g.strokeRect(wx, wy, 46, 50);
        g.beginPath(); g.moveTo(wx + 23, wy); g.lineTo(wx + 23, wy + 50); g.moveTo(wx, wy + 18); g.lineTo(wx + 46, wy + 18); g.stroke();
      }
    }
    return new THREE.CanvasTexture(c);
  }

  function createHouseWallTex(THREE, wallColor) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = wallColor; g.fillRect(0, 0, 256, 128);
    g.strokeStyle = 'rgba(0,0,0,0.14)'; g.lineWidth = 1.5;
    for (let y = 0; y < 128; y += 10) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
    [48, 168].forEach((wx, idx) => {
      g.fillStyle = '#E8EEF5'; g.fillRect(wx - 4, 34, 44, 52);
      g.fillStyle = idx === 0 ? '#FFE299' : '#2B3A4E'; g.fillRect(wx, 38, 36, 44);
      g.strokeStyle = '#E8EEF5'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(wx + 18, 38); g.lineTo(wx + 18, 82); g.moveTo(wx, 54); g.lineTo(wx + 36, 54); g.stroke();
    });
    return new THREE.CanvasTexture(c);
  }

  function createRoofTex(THREE) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#3B3D42'; g.fillRect(0, 0, 128, 128);
    for (let x = 0; x < 128; x += 8) {
      g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(x, 0, 3, 128);
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(x + 3, 0, 2, 128);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 2);
    return tex;
  }

  function createBarrierTex(THREE) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#F8FAFC'; g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#E52521';
    for (let x = -128; x < 384; x += 48) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 24, 0); g.lineTo(x - 16, 128); g.lineTo(x - 40, 128); g.closePath(); g.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }

  // Crisp Badge Text Texture ("CLS 63" / "///AMG") for trunk lid
  function makeBadgeStripTex(isWhite) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 64;
    const g = c.getContext('2d'); g.clearRect(0, 0, 512, 64);
    g.fillStyle = isWhite ? '#252B36' : '#ECF2F8';
    g.font = 'italic 900 32px sans-serif';
    g.fillText('CLS 63', 20, 44);
    g.fillText('///AMG', 370, 44);
    return new THREE.CanvasTexture(c);
  }

  function makeGClassSpareTex() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#ECEFF4'; g.fillRect(0, 0, 256, 256);
    g.beginPath(); g.arc(128, 128, 118, 0, Math.PI * 2);
    g.lineWidth = 16; g.strokeStyle = '#1E222B'; g.stroke();
    g.fillStyle = '#14171F'; g.fillRect(128, 112, 110, 32);
    g.beginPath(); g.arc(128, 128, 34, 0, Math.PI * 2);
    g.fillStyle = '#14171F'; g.fill();
    g.lineWidth = 4; g.strokeStyle = '#CBD5E1'; g.stroke();
    for (let a = 0; a < 3; a++) {
      const ang = -Math.PI / 2 + a * (Math.PI * 2 / 3);
      g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(ang) * 30, 128 + Math.sin(ang) * 30); g.stroke();
    }
    return c;
  }

  function makeKZPlateTex(numStr) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, 256, 64);
    g.strokeStyle = '#111'; g.lineWidth = 5; g.strokeRect(3, 3, 250, 58);
    g.fillStyle = '#00AFCA'; g.fillRect(6, 6, 30, 52);
    g.fillStyle = '#FFD100'; g.beginPath(); g.arc(21, 24, 7, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#FFF'; g.font = '900 12px sans-serif'; g.fillText('KZ', 12, 50);
    g.fillStyle = '#111'; g.font = '900 30px monospace'; g.fillText(numStr || 'E999BM', 44, 44);
    g.strokeStyle = '#111'; g.lineWidth = 3; g.beginPath(); g.moveTo(198, 6); g.lineTo(198, 58); g.stroke();
    g.font = '900 28px monospace'; g.fillText('01', 206, 44);
    return c;
  }

  function makeSignTexture(type, label) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const g = c.getContext('2d'); g.clearRect(0, 0, 256, 256);
    if (type === 'speed') {
      g.beginPath(); g.arc(128, 128, 114, 0, Math.PI * 2);
      g.fillStyle = '#FFFFFF'; g.fill(); g.lineWidth = 24; g.strokeStyle = '#E52521'; g.stroke();
      g.fillStyle = '#111'; g.font = '900 104px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(label, 128, 134);
    } else if (type === 'stop') {
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = Math.PI / 8 + i * Math.PI / 4;
        const x = 128 + Math.cos(a) * 116, y = 128 + Math.sin(a) * 116;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath(); g.fillStyle = '#E52521'; g.fill(); g.lineWidth = 10; g.strokeStyle = '#FFFFFF'; g.stroke();
      g.fillStyle = '#FFF'; g.font = '900 66px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('STOP', 128, 134);
    } else if (type === 'roadworks' || type === 'narrow') {
      g.beginPath(); g.moveTo(128, 18); g.lineTo(240, 224); g.lineTo(16, 224); g.closePath();
      g.fillStyle = type === 'roadworks' ? '#FFD100' : '#FFFFFF'; g.fill();
      g.lineWidth = 20; g.strokeStyle = '#E52521'; g.lineJoin = 'round'; g.stroke();
      g.fillStyle = '#111'; g.font = '900 72px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(type === 'roadworks' ? '⚠' : '><', 128, 165);
    } else if (type === 'crosswalk') {
      g.fillStyle = '#0066CC'; g.fillRect(16, 16, 224, 224);
      g.strokeStyle = '#FFF'; g.lineWidth = 10; g.strokeRect(16, 16, 224, 224);
      g.beginPath(); g.moveTo(128, 42); g.lineTo(212, 206); g.lineTo(44, 206); g.closePath();
      g.fillStyle = '#FFF'; g.fill();
      g.fillStyle = '#111'; g.font = '900 72px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('🚶', 128, 152);
    }
    return c;
  }

  function makeContactShadowTex(THREE) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 128, 16, 64, 128, 62);
    gr.addColorStop(0, 'rgba(0,0,0,0.88)'); gr.addColorStop(0.62, 'rgba(0,0,0,0.52)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 256);
    return new THREE.CanvasTexture(c);
  }

  // ==================== MAIN 3D SIMULATOR ENGINE ====================
  window.DriveSim3D = {
    active: false, paused: false, useThree: false, rafId: null,
    sound: new SoundEngine(),
    canvas: null, renderer: null, scene: null, camera: null, ctx2d: null,
    envMap: null, shadowTex: null, barrierTex: null,
    redGlowTex: null, warmGlowTex: null,

    state: {
      x: 1.5, vx: 0, speed: 0, score: 100, distanceM: 0, violations: 0,
      speedLimit: 60, steerInput: 0, gasPressed: false, brakePressed: false,
      camMode: 'chase', carModel: 'cls63_white', roadOffset: 0, nextEventZ: -90,
      bannerTimer: 0, speedViolationCooldown: 0, chassisPitch: 0, lastTime: 0
    },

    playerCar: null, playerWheels: [], brakeHalos: [], brakeLedMats: [], thirdBrakeLight: null,
    roadMesh: null, roadTex: null, groundTex: null,
    sceneryChunks: [], bots: [], events: [],
    keys: {}, gyroTilt: 0, callbacks: { onScoreUpdate: null },

    getSettings() {
      return window.APP_SETTINGS || {
        soundMaster: 0.75, soundEngine: true, ctrlScheme: 'wheel',
        ctrlSens: 1.0, ctrlCam: 'chase', ctrlTraffic: 'med', carModel: 'cls63_white'
      };
    },

    init(canvasEl, onScoreUpdate) {
      this.canvas = canvasEl;
      this.callbacks.onScoreUpdate = onScoreUpdate;
      this.useThree = (typeof window.THREE !== 'undefined');
      this.bindControls();
    },

    start(chosenCar) {
      if (!this.canvas) return;
      this.sound.init();
      const s = this.getSettings();
      this.resetState(s, chosenCar || s.carModel || 'cls63_white');
      if (this.useThree) this.initThreeScene();
      else { this.ctx2d = this.canvas.getContext('2d'); this.resize(); }
      this.active = true;
      this.paused = false;
      this.state.lastTime = performance.now();
      this.updateControlVisibility();
      const carLabel = this.state.carModel === 'g63' ? 'Mercedes-Benz G 63 AMG' :
                       (this.state.carModel === 'cls63_black' ? 'CLS 63 AMG Black' : 'Mercedes-Benz CLS 63 AMG');
      this.showBanner(`🏎️ ${carLabel} • Лимит 60 км/ч`, '');
      this.loop(performance.now());
    },

    stop() {
      this.active = false;
      if (this.rafId) cancelAnimationFrame(this.rafId);
      this.rafId = null;
      this.sound.stop();
      if (this.callbacks.onScoreUpdate) {
        this.callbacks.onScoreUpdate(Math.max(0, Math.round(this.state.score)), this.state.distanceM / 1000);
      }
    },

    resetState(s, carModel) {
      this.state = {
        x: 1.5, vx: 0, speed: 9, score: 100, distanceM: 0, violations: 0,
        speedLimit: 60, steerInput: 0, gasPressed: false, brakePressed: false,
        camMode: s.ctrlCam || 'chase', carModel: carModel || 'cls63_white',
        roadOffset: 0, nextEventZ: -85, bannerTimer: 0, speedViolationCooldown: 0,
        chassisPitch: 0, lastTime: performance.now()
      };
      this.bots = []; this.events = []; this.playerWheels = [];
      this.brakeHalos = []; this.brakeLedMats = []; this.sceneryChunks = [];
    },

    resize() {
      if (!this.canvas) return;
      const rect = this.canvas.parentElement.getBoundingClientRect();
      const w = Math.max(300, rect.width), h = Math.max(400, rect.height);
      if (this.useThree && this.renderer && this.camera) {
        this.renderer.setSize(w, h, false);
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
      } else { this.canvas.width = w; this.canvas.height = h; }
    },

    initThreeScene() {
      const THREE = window.THREE;
      const rect = this.canvas.parentElement.getBoundingClientRect();
      const w = Math.max(300, rect.width), h = Math.max(400, rect.height);

      if (!this.renderer) {
        this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.08;
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      }
      this.renderer.setSize(w, h, false);

      this.scene = new THREE.Scene();
      this.envMap = createSunsetEnvMap(THREE);
      this.shadowTex = makeContactShadowTex(THREE);
      this.barrierTex = createBarrierTex(THREE);
      this.redGlowTex = createGlowSpriteTex(THREE, 'rgba(255,95,85,1)', 'rgba(255,20,30,0.45)');
      this.warmGlowTex = createGlowSpriteTex(THREE, 'rgba(255,244,200,1)', 'rgba(255,175,75,0.42)');
      this.scene.environment = this.envMap;

      this.scene.fog = new THREE.Fog(0xCCA089, 145, 360);

      this.camera = new THREE.PerspectiveCamera(53, w / h, 0.15, 480);
      this.camera.position.set(1.5, 2.08, 6.45);

      // Balanced Studio + Sunset Lighting (front sunset key + crisp rear fill so player car rear is ALWAYS brightly sculpted!)
      const hemi = new THREE.HemisphereLight(0xFFE8CC, 0x353D32, 0.96);
      this.scene.add(hemi);

      const sun = new THREE.DirectionalLight(0xFFC47E, 1.75);
      sun.position.set(-34, 30, -52);
      sun.castShadow = true;
      sun.shadow.mapSize.width = 1024; sun.shadow.mapSize.height = 1024;
      sun.shadow.camera.near = 10; sun.shadow.camera.far = 180;
      sun.shadow.camera.left = -28; sun.shadow.camera.right = 28;
      sun.shadow.camera.top = 45; sun.shadow.camera.bottom = -45;
      sun.shadow.bias = -0.0005;
      this.scene.add(sun);

      // Rear-Right Warm-Cool Key Fill Light (lights up the rear of CLS 63 AMG & bot cars crisply!)
      const rearFill = new THREE.DirectionalLight(0xDCE8FF, 0.92);
      rearFill.position.set(16, 15, 42);
      this.scene.add(rearFill);

      // Sunset Sky Dome rotated directly ahead (-Z)
      const skyTex = createSunsetSkyTex(THREE);
      const skyDome = new THREE.Mesh(
        new THREE.SphereGeometry(390, 28, 18),
        new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
      );
      skyDome.rotation.y = Math.PI / 2;
      this.scene.add(skyDome);

      // Astana Horizon (Baiterek + Sun Halo + Ferris Wheel + Skyline)
      const horizonGrp = new THREE.Group();
      const silMat = new THREE.MeshBasicMaterial({ color: 0x8F7972, transparent: true, opacity: 0.72, fog: false });
      const bBase = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 4.8, 18, 10), silMat); bBase.position.set(5, 9, -255);
      const bStem = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.2, 34, 10), silMat); bStem.position.set(5, 32, -255);
      const bCrown = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 2.2, 8, 10), silMat); bCrown.position.set(5, 49, -255);
      const bOrb = new THREE.Mesh(new THREE.SphereGeometry(5.6, 16, 16), new THREE.MeshBasicMaterial({ color: 0xFFD994, transparent: true, opacity: 0.92, fog: false }));
      bOrb.position.set(5, 53, -255);
      const bHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.warmGlowTex, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.52, fog: false }));
      bHalo.position.set(5, 53, -250); bHalo.scale.set(42, 42, 1);
      horizonGrp.add(bBase, bStem, bCrown, bOrb, bHalo);

      const fwMat = new THREE.MeshBasicMaterial({ color: 0x9B877E, wireframe: true, transparent: true, opacity: 0.65, fog: false });
      const fw = new THREE.Mesh(new THREE.TorusGeometry(21, 0.75, 6, 22), fwMat); fw.position.set(-22, 24, -250);
      const fwIn = new THREE.Mesh(new THREE.TorusGeometry(15, 0.35, 4, 22), fwMat); fwIn.position.set(-22, 24, -250);
      horizonGrp.add(fw, fwIn);

      for (let i = 0; i < 16; i++) {
        const bw = 6 + (i % 4) * 3, bh = 16 + ((i * 19) % 34);
        const tM = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 6), silMat);
        tM.position.set(-75 + i * 11, bh / 2 - 2, -268);
        horizonGrp.add(tM);
      }
      this.scene.add(horizonGrp);

      // Grass Ground + 3D Concrete Curbs + Weathered Asphalt
      this.groundTex = createGrassGroundTex(THREE);
      const terrain = new THREE.Mesh(
        new THREE.PlaneGeometry(180, 420),
        new THREE.MeshStandardMaterial({ map: this.groundTex, roughness: 0.95, metalness: 0.0 })
      );
      terrain.rotation.x = -Math.PI / 2; terrain.position.set(0, -0.03, -160); terrain.receiveShadow = true;
      this.scene.add(terrain);

      const curbMat = new THREE.MeshStandardMaterial({ color: 0x6B6E75, roughness: 0.88 });
      [-1, 1].forEach(side => {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 420), curbMat);
        curb.position.set(side * (ROAD_HALF_W + 0.22), 0.10, -160); curb.receiveShadow = true;
        this.scene.add(curb);
      });

      const roadPack = createAsphaltTextures(THREE);
      this.roadTex = roadPack.map;
      this.roadMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(ROAD_HALF_W * 2, 420),
        new THREE.MeshStandardMaterial({
          map: this.roadTex, bumpMap: roadPack.bump, bumpScale: 0.04,
          roughness: 0.72, metalness: 0.08, envMap: this.envMap, envMapIntensity: 0.26
        })
      );
      this.roadMesh.rotation.x = -Math.PI / 2; this.roadMesh.position.set(0, 0, -160); this.roadMesh.receiveShadow = true;
      this.scene.add(this.roadMesh);

      // Shared Town & Pure 3D Volumetric Canopy Assets (ZERO sticking-out flat cards!)
      const sharedAssets = {
        fenceGreen: createFenceTex(THREE, '#2E5B4C', '#1D3E33', false),
        fenceWhite: createFenceTex(THREE, '#D2D6DC', '#B0B6BF', true),
        fenceBlue:  createFenceTex(THREE, '#305074', '#1F3652', false),
        fenceGrey:  createFenceTex(THREE, '#5E646C', '#43484E', false),
        aptTex:     createApartmentTex(THREE),
        houseWood:  createHouseWallTex(THREE, '#6D5440'),
        houseBrick: createHouseWallTex(THREE, '#845042'),
        houseCream: createHouseWallTex(THREE, '#B6A894'),
        roofTex:    createRoofTex(THREE),
        barkTex:    createBarkTex(THREE),
        canopyPacks: [
          createRichCanopyTextures(THREE, 0),
          createRichCanopyTextures(THREE, 1),
          createRichCanopyTextures(THREE, 2)
        ],
        bumpSphereGeo: (() => {
          const g = new THREE.IcosahedronGeometry(1.0, 2);
          const p = g.attributes.position;
          for (let i = 0; i < p.count; i++) {
            const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
            const n = 1.0 + 0.14 * Math.sin(x * 5.2 + y * 4.4) * Math.cos(z * 4.8);
            p.setXYZ(i, x * n, y * n, z * n);
          }
          g.computeVertexNormals();
          return g;
        })()
      };

      const CHUNK_LEN = 46;
      for (let i = 0; i < 8; i++) {
        const chunk = this.buildTownChunk(THREE, sharedAssets, CHUNK_LEN, i);
        chunk.position.z = 16 - i * CHUNK_LEN;
        this.scene.add(chunk);
        this.sceneryChunks.push({ mesh: chunk, len: CHUNK_LEN });
      }

      // Build Chosen High-Detail Solid Player Car
      if (this.state.carModel === 'g63') this.playerCar = this.buildG63AMG();
      else this.playerCar = this.buildCLS63AMG(this.state.carModel !== 'cls63_black');
      this.playerCar.position.set(this.state.x, 0, 0);
      this.scene.add(this.playerCar);

      // Spawn High-Detail Traffic Bots
      const trafficCfg = { low: 4, med: 7, high: 11 };
      const botCount = trafficCfg[this.getSettings().ctrlTraffic] || 7;
      for (let i = 0; i < botCount; i++) this.spawnBot(-38 - i * 31);
    },

    // ==================== PURE 3D VOLUMETRIC LUSH TREES (ZERO FLAT STICKING-OUT LEAVES!) ====================
    buildLushTree(THREE, a, style, seed) {
      const grp = new THREE.Group();
      const barkMat = new THREE.MeshStandardMaterial({ map: a.barkTex, roughness: 0.96 });
      const pack = a.canopyPacks[seed % 3];
      const packLight = a.canopyPacks[(seed + 1) % 3];

      const darkCrownMat = new THREE.MeshStandardMaterial({
        map: pack.map, bumpMap: pack.bump, bumpScale: 0.12, roughness: 0.90, metalness: 0.0
      });
      const sunlitCrownMat = new THREE.MeshStandardMaterial({
        map: packLight.map, bumpMap: packLight.bump, bumpScale: 0.12, roughness: 0.88, metalness: 0.0
      });

      const isPoplar = style === 'poplar';
      const trunkH = isPoplar ? 5.8 : 3.9;
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(isPoplar ? 0.14 : 0.22, isPoplar ? 0.36 : 0.45, trunkH, 7),
        barkMat
      );
      trunk.position.y = trunkH / 2; trunk.castShadow = true;
      grp.add(trunk);

      if (isPoplar) {
        // 7 organically overlapping sculpted 3D foliage clusters -> lush tall poplar silhouette, ZERO flat planes!
        const lobes = [
          { x:  0.00, y: 4.2, z:  0.00, sx: 1.45, sy: 1.75, sz: 1.45, lit: false },
          { x:  0.45, y: 5.8, z: -0.35, sx: 1.55, sy: 1.85, sz: 1.50, lit: false },
          { x: -0.42, y: 6.4, z:  0.38, sx: 1.50, sy: 1.90, sz: 1.45, lit: true  },
          { x:  0.22, y: 8.2, z:  0.25, sx: 1.55, sy: 2.00, sz: 1.50, lit: true  },
          { x: -0.28, y: 9.6, z: -0.22, sx: 1.32, sy: 1.85, sz: 1.32, lit: false },
          { x:  0.12, y: 11.1, z: 0.10, sx: 1.02, sy: 1.55, sz: 1.02, lit: true  },
          { x:  0.00, y: 12.4, z: 0.00, sx: 0.68, sy: 1.15, sz: 0.68, lit: true  }
        ];
        lobes.forEach((lb, li) => {
          const m = new THREE.Mesh(a.bumpSphereGeo, lb.lit ? sunlitCrownMat : darkCrownMat);
          m.position.set(lb.x, lb.y, lb.z);
          m.scale.set(lb.sx, lb.sy, lb.sz);
          m.rotation.set(li * 0.7, seed + li * 1.1, li * 0.4);
          m.castShadow = true; m.receiveShadow = true;
          grp.add(m);
        });
      } else {
        // 7 overlapping sculpted 3D lobes for lush spreading broadleaf tree (ZERO flat planes!)
        const lobes = [
          { x:  0.0, y: 6.3, z:  0.0, r: 2.05, lit: true  },
          { x: -1.5, y: 5.0, z:  0.9, r: 1.65, lit: false },
          { x:  1.6, y: 5.2, z: -0.8, r: 1.75, lit: true  },
          { x: -1.0, y: 5.4, z: -1.3, r: 1.58, lit: false },
          { x:  1.1, y: 4.8, z:  1.2, r: 1.55, lit: false },
          { x: -0.4, y: 7.4, z:  0.4, r: 1.35, lit: true  },
          { x:  0.6, y: 6.9, z: -0.5, r: 1.30, lit: true  }
        ];
        lobes.forEach((lb, li) => {
          const m = new THREE.Mesh(a.bumpSphereGeo, lb.lit ? sunlitCrownMat : darkCrownMat);
          m.position.set(lb.x, lb.y, lb.z);
          m.scale.set(lb.r, lb.r * 0.86, lb.r);
          m.rotation.set(li * 0.5, seed + li * 0.9, li * 0.6);
          m.castShadow = true; m.receiveShadow = true;
          grp.add(m);
        });
      }
      return grp;
    },

    buildTownChunk(THREE, a, len, seed) {
      const grp = new THREE.Group();
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x7A7C7E, roughness: 0.85, metalness: 0.25 });
      const wireMat = new THREE.LineBasicMaterial({ color: 0x1A1B1E });
      const roofMat = new THREE.MeshStandardMaterial({ map: a.roofTex, roughness: 0.85 });
      const aptMat = new THREE.MeshStandardMaterial({ map: a.aptTex, roughness: 0.88 });
      const bPack = a.canopyPacks[seed % 3];
      const bushMat = new THREE.MeshStandardMaterial({ map: bPack.map, bumpMap: bPack.bump, bumpScale: 0.1, roughness: 0.92 });
      const fencePool = [a.fenceGreen, a.fenceWhite, a.fenceBlue, a.fenceGrey];
      const houseWalls = [a.houseWood, a.houseBrick, a.houseCream];

      [-1, 1].forEach((side, sIdx) => {
        const fenceX = side * (ROAD_HALF_W + 3.0);

        for (let f = 0; f < 2; f++) {
          const fTex = fencePool[(seed + f + sIdx * 2) % fencePool.length];
          const fMesh = new THREE.Mesh(
            new THREE.BoxGeometry(0.18, 2.2, len / 2 - 0.6),
            new THREE.MeshStandardMaterial({ map: fTex, roughness: 0.62, metalness: 0.32 })
          );
          fMesh.position.set(fenceX, 1.1, -len / 4 + f * (len / 2));
          fMesh.castShadow = true; fMesh.receiveShadow = true;
          grp.add(fMesh);
        }

        for (let sh = 0; sh < 3; sh++) {
          const bush = new THREE.Mesh(a.bumpSphereGeo, bushMat);
          bush.position.set(side * (ROAD_HALF_W + 2.1), 0.55, -len * 0.35 + sh * (len * 0.33));
          bush.scale.set(0.95, 0.72, 1.45); bush.castShadow = true;
          grp.add(bush);
        }

        for (let h = 0; h < 2; h++) {
          const hGrp = new THREE.Group();
          const hw = 7.6 + ((seed + h) % 3) * 1.4, hd = 9.0 + ((seed + sIdx) % 2) * 2.4, hh = 3.8 + ((seed + h + sIdx) % 2) * 1.0;
          const walls = new THREE.Mesh(
            new THREE.BoxGeometry(hw, hh, hd),
            new THREE.MeshStandardMaterial({ map: houseWalls[(seed + h + sIdx) % 3], roughness: 0.9 })
          );
          walls.position.y = hh / 2; walls.castShadow = true; walls.receiveShadow = true;
          hGrp.add(walls);

          const roofGeo = new THREE.ConeGeometry(Math.max(hw, hd) * 0.78, 2.5, 4); roofGeo.rotateY(Math.PI / 4);
          const roof = new THREE.Mesh(roofGeo, roofMat); roof.position.y = hh + 1.25; roof.castShadow = true;
          hGrp.add(roof);
          hGrp.position.set(side * (ROAD_HALF_W + 10.6 + (h % 2) * 2.0), 0, -len / 4 + h * (len / 2));
          grp.add(hGrp);
        }

        if ((seed + sIdx) % 2 === 0) {
          const apt = new THREE.Mesh(new THREE.BoxGeometry(11, 16.5, 22), aptMat);
          apt.position.set(side * (ROAD_HALF_W + 25.5), 8.25, (sIdx === 0 ? -7 : 6)); apt.castShadow = true;
          grp.add(apt);
        }

        const poleX = side * (ROAD_HALF_W + 1.4);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.15, 9.0, 6), poleMat); pole.position.set(poleX, 4.5, 0); pole.castShadow = true;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.12), poleMat); arm.position.set(poleX, 8.6, 0);
        const lampArm = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.10, 0.10), poleMat); lampArm.position.set(poleX - side * 0.9, 7.6, 0);
        const lampGlow = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.warmGlowTex, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.72
        }));
        lampGlow.position.set(poleX - side * 1.85, 7.45, 0); lampGlow.scale.set(2.8, 2.8, 1);
        grp.add(pole, arm, lampArm, lampGlow);

        [-0.55, 0, 0.55].forEach(wxOff => {
          const pts = [];
          for (let k = 0; k <= 8; k++) {
            const t = k / 8;
            pts.push(new THREE.Vector3(poleX + wxOff, 8.65 - Math.sin(t * Math.PI) * 0.55, -len / 2 + t * len));
          }
          grp.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
        });

        for (let tr = 0; tr < 3; tr++) {
          const style = (seed + tr + sIdx) % 3 === 0 ? 'broadleaf' : 'poplar';
          const tree = this.buildLushTree(THREE, a, style, seed * 7 + tr * 3 + sIdx);
          const tx = side * (ROAD_HALF_W + 4.0 + (tr % 2) * 2.8);
          const tz = -len * 0.36 + tr * (len * 0.34);
          tree.position.set(tx, 0, tz);
          const sc = 0.86 + ((seed + tr) % 3) * 0.14;
          tree.scale.set(sc, sc, sc);
          grp.add(tree);
        }
      });

      return grp;
    },

    // Realistic Multi-Spoke AMG / Alloy Wheel
    buildWheel(THREE, radius, width, isAMG) {
      const wg = new THREE.Group();
      const tireMat = new THREE.MeshStandardMaterial({ color: 0x14161A, roughness: 0.9, metalness: 0.05 });
      const rimMat = new THREE.MeshStandardMaterial({
        color: isAMG ? 0x2A303C : 0xCBD5E1, metalness: 0.88, roughness: 0.22, envMap: this.envMap
      });
      const lipMat = new THREE.MeshStandardMaterial({ color: 0xECEFF5, metalness: 0.95, roughness: 0.12, envMap: this.envMap });

      const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 20); tireGeo.rotateZ(Math.PI / 2);
      const tMesh = new THREE.Mesh(tireGeo, tireMat); tMesh.castShadow = true; wg.add(tMesh);

      const rimGeo = new THREE.CylinderGeometry(radius * 0.69, radius * 0.69, width + 0.02, 16); rimGeo.rotateZ(Math.PI / 2);
      wg.add(new THREE.Mesh(rimGeo, rimMat));

      for (let s = 0; s < 5; s++) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(width + 0.032, radius * 0.095, radius * 1.24), lipMat);
        sp.rotation.x = (s / 5) * Math.PI * 2;
        wg.add(sp);
      }

      const lipGeo = new THREE.TorusGeometry(radius * 0.67, 0.024, 6, 20); lipGeo.rotateY(Math.PI / 2);
      const lipL = new THREE.Mesh(lipGeo, lipMat); lipL.position.x = -width / 2 - 0.005;
      const lipR = new THREE.Mesh(lipGeo, lipMat); lipR.position.x = width / 2 + 0.005;
      wg.add(lipL, lipR);

      if (isAMG) {
        const cal = new THREE.Mesh(new THREE.BoxGeometry(width * 0.76, radius * 0.40, radius * 0.24), new THREE.MeshBasicMaterial({ color: 0xE52521 }));
        cal.position.set(0, 0.05, 0.12);
        wg.add(cal);
      }
      return wg;
    },

    // REAL 3D EXTRUDED CLS C218 LEAF TAILLIGHT ASSEMBLY (Sits cleanly proud of the rear trunk — NEVER clips or disappears!)
    buildCLS3DTaillight(THREE, side) {
      const grp = new THREE.Group();
      // Leaf-shaped sculpted outer housing
      const outer = new THREE.Shape();
      outer.moveTo(0.0,  0.04);
      outer.quadraticCurveTo(0.18, 0.12, 0.36, 0.09);
      outer.quadraticCurveTo(0.42, -0.02, 0.28, -0.09);
      outer.quadraticCurveTo(0.10, -0.10, 0.0, 0.04);
      outer.closePath();

      const lensGeo = new THREE.ExtrudeGeometry(outer, { depth: 0.032, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 });
      const housingMat = new THREE.MeshStandardMaterial({ color: 0x5C0610, roughness: 0.12, metalness: 0.35, envMap: this.envMap });
      const housing = new THREE.Mesh(lensGeo, housingMat);
      grp.add(housing);

      // Glowing Bright Red LED Outer C-Flame Strip (3D proud rib!)
      const ledOuter = new THREE.Shape();
      ledOuter.moveTo(0.03, 0.035);
      ledOuter.quadraticCurveTo(0.18, 0.10, 0.33, 0.075);
      ledOuter.quadraticCurveTo(0.37, -0.01, 0.26, -0.072);
      ledOuter.quadraticCurveTo(0.11, -0.08, 0.03, 0.035);
      ledOuter.closePath();
      const hole = new THREE.Path();
      hole.moveTo(0.08, 0.025);
      hole.quadraticCurveTo(0.18, 0.068, 0.29, 0.052);
      hole.quadraticCurveTo(0.32, 0.00, 0.23, -0.045);
      hole.quadraticCurveTo(0.13, -0.048, 0.08, 0.025);
      ledOuter.holes.push(hole);

      const ledMat = new THREE.MeshBasicMaterial({ color: 0xFF2222 });
      this.brakeLedMats.push(ledMat);
      const ledRibbon = new THREE.Mesh(new THREE.ExtrudeGeometry(ledOuter, { depth: 0.012, bevelEnabled: false }), ledMat);
      ledRibbon.position.z = 0.032;
      grp.add(ledRibbon);

      // Inner Warm Amber/White Fiber-Optic Wing Core
      const coreShape = new THREE.Shape();
      coreShape.moveTo(0.10, 0.022);
      coreShape.quadraticCurveTo(0.19, 0.052, 0.28, 0.040);
      coreShape.quadraticCurveTo(0.28, -0.005, 0.21, -0.032);
      coreShape.quadraticCurveTo(0.14, -0.032, 0.10, 0.022);
      coreShape.closePath();
      const coreMesh = new THREE.Mesh(new THREE.ShapeGeometry(coreShape), new THREE.MeshBasicMaterial({ color: 0xFFA26B }));
      coreMesh.position.z = 0.042;
      grp.add(coreMesh);

      if (side < 0) {
        grp.scale.x = -1;
        grp.position.set(-0.37, 0.69, 2.405);
        grp.rotation.y = -0.08;
      } else {
        grp.position.set(0.37, 0.69, 2.405);
        grp.rotation.y = 0.08;
      }
      return grp;
    },

    // REAL 3D CHROME MERCEDES-BENZ 3-POINTED STAR EMBLEM
    build3DStar(THREE, radius, mat) {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.13, 8, 24), mat);
      g.add(ring);
      for (let i = 0; i < 3; i++) {
        const ang = Math.PI / 2 + i * (Math.PI * 2 / 3);
        const sp = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.16, radius * 0.96, radius * 0.14), mat);
        sp.position.set(Math.cos(ang) * radius * 0.45, Math.sin(ang) * radius * 0.45, 0);
        sp.rotation.z = ang - Math.PI / 2;
        g.add(sp);
      }
      return g;
    },

    // ==================== 1. HIGH-QUALITY 3D MERCEDES-BENZ CLS 63 AMG ====================
    buildCLS63AMG(isWhite) {
      const THREE = window.THREE;
      const car = new THREE.Group();

      // Contact Shadow
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(2.65, 5.4),
        new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false })
      );
      shadow.rotation.x = -Math.PI / 2; shadow.position.set(0, 0.02, 0);
      car.add(shadow);

      const PaintMatClass = THREE.MeshPhysicalMaterial || THREE.MeshStandardMaterial;
      const paintMat = new PaintMatClass({
        color: isWhite ? 0xF2F4F7 : 0x121620,
        metalness: isWhite ? 0.10 : 0.68,
        roughness: isWhite ? 0.22 : 0.16,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        envMap: this.envMap,
        envMapIntensity: isWhite ? 0.85 : 1.35
      });

      const glassMat = new PaintMatClass({
        color: 0x0D1520, metalness: 0.88, roughness: 0.06,
        clearcoat: 1.0, clearcoatRoughness: 0.04, envMap: this.envMap, envMapIntensity: 2.0
      });

      const trimMat = new THREE.MeshStandardMaterial({ color: 0x161922, roughness: 0.55, metalness: 0.35 });
      const chromeMat = new THREE.MeshStandardMaterial({ color: 0xF0F4F8, metalness: 0.96, roughness: 0.10, envMap: this.envMap });

      const clsStations = [
        { z: -2.44, yBot: 0.25, wBot: 0.62, yMid: 0.42, wMid: 0.76, yBelt: 0.58, wBelt: 0.70, yRoof: 0.62, wRoof: 0.52, crown: 0.02 },  // 0
        { z: -2.24, yBot: 0.23, wBot: 0.84, yMid: 0.50, wMid: 0.93, yBelt: 0.70, wBelt: 0.87, yRoof: 0.75, wRoof: 0.70, crown: 0.03 },  // 1
        { z: -1.84, yBot: 0.22, wBot: 0.91, yMid: 0.55, wMid: 0.98, yBelt: 0.82, wBelt: 0.92, yRoof: 0.85, wRoof: 0.75, crown: 0.035 }, // 2
        { z: -1.28, yBot: 0.22, wBot: 0.92, yMid: 0.56, wMid: 0.99, yBelt: 0.87, wBelt: 0.92, yRoof: 0.89, wRoof: 0.76, crown: 0.035 }, // 3
        { z: -0.88, yBot: 0.22, wBot: 0.91, yMid: 0.56, wMid: 0.97, yBelt: 0.89, wBelt: 0.91, yRoof: 0.94, wRoof: 0.73, crown: 0.04 },  // 4
        { z: -0.50, yBot: 0.22, wBot: 0.91, yMid: 0.56, wMid: 0.96, yBelt: 0.90, wBelt: 0.90, yRoof: 1.19, wRoof: 0.67, crown: 0.045 }, // 5
        { z: -0.08, yBot: 0.22, wBot: 0.91, yMid: 0.56, wMid: 0.96, yBelt: 0.91, wBelt: 0.90, yRoof: 1.35, wRoof: 0.62, crown: 0.05 },  // 6
        { z:  0.44, yBot: 0.22, wBot: 0.92, yMid: 0.57, wMid: 0.97, yBelt: 0.92, wBelt: 0.91, yRoof: 1.36, wRoof: 0.61, crown: 0.05 },  // 7
        { z:  0.94, yBot: 0.23, wBot: 0.93, yMid: 0.59, wMid: 1.00, yBelt: 0.94, wBelt: 0.94, yRoof: 1.24, wRoof: 0.62, crown: 0.045 }, // 8
        { z:  1.42, yBot: 0.24, wBot: 0.94, yMid: 0.61, wMid: 1.02, yBelt: 0.96, wBelt: 0.95, yRoof: 1.04, wRoof: 0.66, crown: 0.04 },  // 9
        { z:  1.78, yBot: 0.25, wBot: 0.93, yMid: 0.62, wMid: 1.01, yBelt: 0.96, wBelt: 0.95, yRoof: 0.98, wRoof: 0.72, crown: 0.035 }, // 10
        { z:  2.10, yBot: 0.26, wBot: 0.89, yMid: 0.62, wMid: 0.96, yBelt: 0.94, wBelt: 0.90, yRoof: 0.95, wRoof: 0.74, crown: 0.03 },  // 11
        { z:  2.30, yBot: 0.28, wBot: 0.84, yMid: 0.60, wMid: 0.91, yBelt: 0.90, wBelt: 0.86, yRoof: 0.91, wRoof: 0.70, crown: 0.02 },  // 12
        { z:  2.40, yBot: 0.30, wBot: 0.80, yMid: 0.59, wMid: 0.87, yBelt: 0.87, wBelt: 0.82, yRoof: 0.88, wRoof: 0.68, crown: 0.015 }  // 13
      ];

      // 1. Clean Split-Normal Body Shell (ZERO diagonal creases!)
      car.add(createCleanCarBodyGroup(THREE, clsStations, paintMat));

      // 2. Crisp Conformal Flush Glass
      car.add(new THREE.Mesh(createConformalGlassGeo(THREE, clsStations, 7, 9, 5, 7, 0.014, 0.88), glassMat));
      car.add(new THREE.Mesh(createConformalGlassGeo(THREE, clsStations, 4, 6, 5, 7, 0.014, 0.88), glassMat));
      car.add(new THREE.Mesh(createConformalGlassGeo(THREE, clsStations, 5, 9, 3, 5, 0.012, 1.0), glassMat));
      car.add(new THREE.Mesh(createConformalGlassGeo(THREE, clsStations, 5, 9, 7, 9, 0.012, 1.0), glassMat));

      // 3. Real 3D Modeled CLS Leaf LED Taillights (left & right — crisp, bright, NEVER clipped!)
      car.add(this.buildCLS3DTaillight(THREE, -1));
      car.add(this.buildCLS3DTaillight(THREE,  1));

      // Real Additive Bloom Brake Light Halos
      const haloL = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.redGlowTex, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.42 }));
      haloL.position.set(-0.58, 0.72, 2.48); haloL.scale.set(0.85, 0.45, 1);
      const haloR = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.redGlowTex, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.42 }));
      haloR.position.set(0.58, 0.72, 2.48); haloR.scale.set(0.85, 0.45, 1);
      car.add(haloL, haloR);
      this.brakeHalos = [haloL, haloR];

      // 4. Real 3D Trunk Chrome Bar + 3D Mercedes Star + Badges + Recessed KZ Plate
      const chromeBar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.022, 0.025), chromeMat);
      chromeBar.position.set(0, 0.72, 2.412);
      car.add(chromeBar);

      const star = this.build3DStar(THREE, 0.056, isWhite ? new THREE.MeshStandardMaterial({ color: 0x3A4352, metalness: 0.92, roughness: 0.15, envMap: this.envMap }) : chromeMat);
      star.position.set(0, 0.805, 2.422);
      car.add(star);

      const badgePlane = new THREE.Mesh(
        new THREE.PlaneGeometry(0.76, 0.095),
        new THREE.MeshBasicMaterial({ map: makeBadgeStripTex(isWhite), transparent: true })
      );
      badgePlane.position.set(0, 0.775, 2.416);
      car.add(badgePlane);

      // Recessed Plate Pocket + High-Res KZ License Plate
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.015), new THREE.MeshStandardMaterial({ color: isWhite ? 0xC8CDD5 : 0x090B10, roughness: 0.7 }));
      pocket.position.set(0, 0.58, 2.408);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.49, 0.125), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(makeKZPlateTex('E999BM')) }));
      plate.position.set(0, 0.58, 2.420);
      car.add(pocket, plate);

      // 5. Shark-Fin Antenna + Gloss-Black AMG Lip Spoiler + 3rd High-Mount Brake Light
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.11, 5), paintMat);
      fin.position.set(0, 1.42, 0.56); fin.rotation.x = -0.35;
      const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.038, 0.10), trimMat);
      spoiler.position.set(0, 0.935, 2.25); spoiler.rotation.x = 0.16;
      this.thirdBrakeLight = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.026, 0.03), new THREE.MeshBasicMaterial({ color: 0x45050A }));
      this.thirdBrakeLight.position.set(0, 1.35, 0.72);
      car.add(fin, spoiler, this.thirdBrakeLight);

      // 6. Integrated Sculpted Black AMG Rear Diffuser + Fins + Red Center Fog Lamp + Quad Chrome AMG Exhausts
      const diff = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.16, 0.10), trimMat);
      diff.position.set(0, 0.34, 2.385);
      [-0.24, -0.08, 0.08, 0.24].forEach(fx => {
        const fM = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.14, 0.12), trimMat);
        fM.position.set(fx, 0.33, 2.40);
        car.add(fM);
      });
      const fogLed = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.034, 0.03), new THREE.MeshBasicMaterial({ color: 0xFF2820 }));
      fogLed.position.set(0, 0.35, 2.44);
      car.add(diff, fogLed);

      [-0.58, -0.42, 0.42, 0.58].forEach(ex => {
        const tip = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.068, 0.13), chromeMat); tip.position.set(ex, 0.31, 2.405);
        const hole = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.042, 0.04), new THREE.MeshBasicMaterial({ color: 0x050505 })); hole.position.set(ex, 0.31, 2.46);
        car.add(tip, hole);
      });

      // Side Mirrors + Subtle Door Handles
      [-0.96, 0.96].forEach(mx => {
        const mir = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), trimMat);
        mir.scale.set(1.25, 0.68, 0.88); mir.position.set(mx, 0.95, -0.45);
        car.add(mir);
      });

      // 7. Recessed Dark Wheel Wells + Cleanly Tucked AMG Wheels (ZERO sticking out!)
      const wellMat = new THREE.MeshBasicMaterial({ color: 0x07080B });
      this.playerWheels = [];
      [[-0.83, 0.35, -1.46], [0.83, 0.35, -1.46], [-0.85, 0.36, 1.42], [0.85, 0.36, 1.42]].forEach(p => {
        const well = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.41, 0.24, 14), wellMat);
        well.rotation.z = Math.PI / 2; well.position.set(p[0] * 0.92, p[1] + 0.04, p[2]);
        car.add(well);
        const w = this.buildWheel(THREE, 0.355, 0.25, true);
        w.position.set(p[0], p[1], p[2]);
        car.add(w);
        this.playerWheels.push(w);
      });

      return car;
    },

    // ==================== 2. HIGH-QUALITY 3D WHITE MERCEDES-BENZ G 63 AMG ====================
    buildG63AMG() {
      const THREE = window.THREE;
      const car = new THREE.Group();
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(2.65, 5.2),
        new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false })
      );
      shadow.rotation.x = -Math.PI / 2; shadow.position.set(0, 0.02, 0);
      car.add(shadow);

      const PaintMatClass = THREE.MeshPhysicalMaterial || THREE.MeshStandardMaterial;
      const whiteMat = new PaintMatClass({
        color: 0xF2F4F7, metalness: 0.10, roughness: 0.22, clearcoat: 1.0, clearcoatRoughness: 0.08, envMap: this.envMap, envMapIntensity: 0.85
      });
      const glassMat = new PaintMatClass({
        color: 0x0E1622, metalness: 0.90, roughness: 0.06, clearcoat: 1.0, envMap: this.envMap, envMapIntensity: 2.0
      });
      const trimMat = new THREE.MeshStandardMaterial({ color: 0x181B22, roughness: 0.68, metalness: 0.25 });
      const chromeMat = new THREE.MeshStandardMaterial({ color: 0xECF0F6, metalness: 0.95, roughness: 0.12, envMap: this.envMap });

      const gStations = [
        { z: -2.25, yBot: 0.38, wBot: 0.88, yMid: 0.68, wMid: 0.95, yBelt: 1.08, wBelt: 0.92, yRoof: 1.12, wRoof: 0.82, crown: 0.02 },
        { z: -1.10, yBot: 0.36, wBot: 0.94, yMid: 0.72, wMid: 0.98, yBelt: 1.14, wBelt: 0.94, yRoof: 1.18, wRoof: 0.86, crown: 0.02 },
        { z: -0.78, yBot: 0.36, wBot: 0.94, yMid: 0.72, wMid: 0.98, yBelt: 1.15, wBelt: 0.94, yRoof: 1.90, wRoof: 0.86, crown: 0.025 },
        { z:  1.95, yBot: 0.36, wBot: 0.94, yMid: 0.72, wMid: 0.98, yBelt: 1.16, wBelt: 0.94, yRoof: 1.91, wRoof: 0.86, crown: 0.025 },
        { z:  2.22, yBot: 0.38, wBot: 0.90, yMid: 0.72, wMid: 0.95, yBelt: 1.15, wBelt: 0.90, yRoof: 1.84, wRoof: 0.82, crown: 0.02 }
      ];
      car.add(createCleanCarBodyGroup(THREE, gStations, whiteMat));

      [-0.96, 0.96].forEach(sx => {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 4.32), trimMat); strip.position.set(sx, 0.98, 0);
        const step = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 2.0), chromeMat); step.position.set(sx * 1.01, 0.36, 0);
        const sw = new THREE.Mesh(new THREE.PlaneGeometry(2.65, 0.54), glassMat);
        sw.position.set(sx * 0.935, 1.54, 0.58); sw.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        car.add(strip, step, sw);
      });

      const rwFrame = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.58, 0.04), trimMat); rwFrame.position.set(0, 1.54, 2.22);
      const rwGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 0.48), glassMat); rwGlass.position.set(0, 1.54, 2.245);
      const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.028, 0.03), trimMat); wiper.position.set(0.14, 1.37, 2.26); wiper.rotation.z = 0.22;
      car.add(rwFrame, rwGlass, wiper);

      const spareGeo = new THREE.CylinderGeometry(0.43, 0.43, 0.26, 26); spareGeo.rotateX(Math.PI / 2);
      const spareRing = new THREE.Mesh(spareGeo, trimMat); spareRing.position.set(0, 1.00, 2.38); spareRing.castShadow = true;
      const spareFace = new THREE.Mesh(
        new THREE.CircleGeometry(0.42, 26),
        new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(makeGClassSpareTex()), roughness: 0.25, metalness: 0.45, envMap: this.envMap })
      );
      spareFace.position.set(0, 1.00, 2.515);
      car.add(spareRing, spareFace);

      const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.24, 0.20), whiteMat); bumper.position.set(0, 0.44, 2.26);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.135), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(makeKZPlateTex('777AMG')) }));
      plate.position.set(0, 0.44, 2.365);
      car.add(bumper, plate);

      const tlMat = new THREE.MeshBasicMaterial({ color: 0xFF2228 });
      this.brakeLedMats.push(tlMat);
      const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.06), tlMat); tlL.position.set(-0.68, 0.64, 2.26);
      const tlR = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.06), tlMat); tlR.position.set(0.68, 0.64, 2.26);
      const haloL = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.redGlowTex, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.42 }));
      haloL.position.set(-0.68, 0.64, 2.32); haloL.scale.set(0.8, 0.45, 1);
      const haloR = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.redGlowTex, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.42 }));
      haloR.position.set(0.68, 0.64, 2.32); haloR.scale.set(0.8, 0.45, 1);
      car.add(tlL, tlR, haloL, haloR);
      this.brakeHalos = [haloL, haloR];

      this.thirdBrakeLight = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.04), new THREE.MeshBasicMaterial({ color: 0x45050A }));
      this.thirdBrakeLight.position.set(0, 1.88, 2.22);
      car.add(this.thirdBrakeLight);

      this.playerWheels = [];
      [[-0.84, 0.42, -1.42], [0.84, 0.42, -1.42], [-0.84, 0.42, 1.42], [0.84, 0.42, 1.42]].forEach(p => {
        const w = this.buildWheel(THREE, 0.42, 0.28, true);
        w.position.set(p[0], p[1], p[2]);
        car.add(w);
        this.playerWheels.push(w);
      });
      return car;
    },

    // ==================== CLEAN HIGH-DETAIL BOT TRAFFIC CARS (ZERO CREASES, REAL 3D OPTICS!) ====================
    buildBotCarMesh(kind, colorHex) {
      const THREE = window.THREE;
      const car = new THREE.Group();
      const sh = new THREE.Mesh(
        new THREE.PlaneGeometry(2.4, 4.9),
        new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false })
      );
      sh.rotation.x = -Math.PI / 2; sh.position.set(0, 0.02, 0);
      car.add(sh);

      const PaintMatClass = THREE.MeshPhysicalMaterial || THREE.MeshStandardMaterial;
      const paintMat = new PaintMatClass({
        color: colorHex, metalness: 0.42, roughness: 0.24,
        clearcoat: 0.85, clearcoatRoughness: 0.12, envMap: this.envMap, envMapIntensity: 0.95
      });
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0x111C2C, metalness: 0.90, roughness: 0.07, envMap: this.envMap, envMapIntensity: 1.7
      });
      const trimMat = new THREE.MeshStandardMaterial({ color: 0x181B22, roughness: 0.65 });
      const chromeMat = new THREE.MeshStandardMaterial({ color: 0xE2E8F0, metalness: 0.92, roughness: 0.14, envMap: this.envMap });
      const tailMat = new THREE.MeshBasicMaterial({ color: 0xFF2228 });
      const revMat = new THREE.MeshBasicMaterial({ color: 0xF1F5F9 });
      const headMat = new THREE.MeshBasicMaterial({ color: 0xFFF5D8 });

      let stations, rearZ, frontZ, ty, wr = 0.35, wz = 1.38, tw = 0.82, rGlassStart = 4, rGlassEnd = 5, fGlassStart = 2, fGlassEnd = 3;
      if (kind === 'crossover') {
        stations = [
          { z: -2.30, yBot: 0.32, wBot: 0.72, yMid: 0.56, wMid: 0.86, yBelt: 0.84, wBelt: 0.80, yRoof: 0.90, wRoof: 0.66, crown: 0.03 },
          { z: -1.80, yBot: 0.30, wBot: 0.90, yMid: 0.64, wMid: 0.97, yBelt: 0.98, wBelt: 0.92, yRoof: 1.02, wRoof: 0.76, crown: 0.03 },
          { z: -0.92, yBot: 0.30, wBot: 0.91, yMid: 0.65, wMid: 0.98, yBelt: 1.02, wBelt: 0.92, yRoof: 1.08, wRoof: 0.76, crown: 0.035 },
          { z: -0.34, yBot: 0.30, wBot: 0.91, yMid: 0.65, wMid: 0.98, yBelt: 1.04, wBelt: 0.92, yRoof: 1.62, wRoof: 0.68, crown: 0.045 },
          { z:  1.45, yBot: 0.30, wBot: 0.91, yMid: 0.66, wMid: 0.98, yBelt: 1.06, wBelt: 0.92, yRoof: 1.60, wRoof: 0.66, crown: 0.04 },
          { z:  2.14, yBot: 0.33, wBot: 0.86, yMid: 0.68, wMid: 0.93, yBelt: 1.06, wBelt: 0.88, yRoof: 1.18, wRoof: 0.70, crown: 0.03 },
          { z:  2.30, yBot: 0.36, wBot: 0.78, yMid: 0.66, wMid: 0.86, yBelt: 0.98, wBelt: 0.80, yRoof: 1.02, wRoof: 0.64, crown: 0.02 }
        ];
        rearZ = 2.31; frontZ = -2.31; ty = 0.86; wr = 0.39; tw = 0.84; rGlassStart = 4; rGlassEnd = 5;
      } else if (kind === 'suv') {
        stations = [
          { z: -2.24, yBot: 0.38, wBot: 0.86, yMid: 0.68, wMid: 0.94, yBelt: 1.06, wBelt: 0.90, yRoof: 1.10, wRoof: 0.80, crown: 0.02 },
          { z: -1.05, yBot: 0.36, wBot: 0.92, yMid: 0.70, wMid: 0.97, yBelt: 1.12, wBelt: 0.93, yRoof: 1.16, wRoof: 0.84, crown: 0.02 },
          { z: -0.75, yBot: 0.36, wBot: 0.92, yMid: 0.70, wMid: 0.97, yBelt: 1.14, wBelt: 0.93, yRoof: 1.86, wRoof: 0.84, crown: 0.025 },
          { z:  2.05, yBot: 0.36, wBot: 0.92, yMid: 0.70, wMid: 0.97, yBelt: 1.14, wBelt: 0.93, yRoof: 1.86, wRoof: 0.84, crown: 0.025 },
          { z:  2.24, yBot: 0.38, wBot: 0.88, yMid: 0.70, wMid: 0.93, yBelt: 1.12, wBelt: 0.89, yRoof: 1.80, wRoof: 0.81, crown: 0.02 }
        ];
        rearZ = 2.25; frontZ = -2.25; ty = 0.76; wr = 0.40; tw = 0.84; fGlassStart = 1; fGlassEnd = 2; rGlassStart = 3; rGlassEnd = 4;
      } else if (kind === 'coupe') {
        stations = [
          { z: -2.26, yBot: 0.22, wBot: 0.66, yMid: 0.42, wMid: 0.82, yBelt: 0.62, wBelt: 0.76, yRoof: 0.66, wRoof: 0.58, crown: 0.02 },
          { z: -1.60, yBot: 0.20, wBot: 0.89, yMid: 0.50, wMid: 0.96, yBelt: 0.78, wBelt: 0.90, yRoof: 0.82, wRoof: 0.73, crown: 0.03 },
          { z: -0.75, yBot: 0.20, wBot: 0.89, yMid: 0.52, wMid: 0.96, yBelt: 0.84, wBelt: 0.89, yRoof: 0.92, wRoof: 0.71, crown: 0.035 },
          { z: -0.10, yBot: 0.20, wBot: 0.89, yMid: 0.52, wMid: 0.96, yBelt: 0.86, wBelt: 0.89, yRoof: 1.26, wRoof: 0.59, crown: 0.045 },
          { z:  0.85, yBot: 0.22, wBot: 0.91, yMid: 0.55, wMid: 0.98, yBelt: 0.88, wBelt: 0.91, yRoof: 1.20, wRoof: 0.59, crown: 0.04 },
          { z:  1.75, yBot: 0.24, wBot: 0.89, yMid: 0.56, wMid: 0.95, yBelt: 0.88, wBelt: 0.89, yRoof: 0.90, wRoof: 0.69, crown: 0.03 },
          { z:  2.26, yBot: 0.28, wBot: 0.78, yMid: 0.54, wMid: 0.86, yBelt: 0.82, wBelt: 0.80, yRoof: 0.84, wRoof: 0.64, crown: 0.02 }
        ];
        rearZ = 2.27; frontZ = -2.27; ty = 0.66; wr = 0.34; tw = 0.83; rGlassStart = 4; rGlassEnd = 5;
      } else {
        stations = [
          { z: -2.35, yBot: 0.25, wBot: 0.68, yMid: 0.45, wMid: 0.82, yBelt: 0.66, wBelt: 0.76, yRoof: 0.70, wRoof: 0.58, crown: 0.02 },
          { z: -1.80, yBot: 0.23, wBot: 0.88, yMid: 0.54, wMid: 0.95, yBelt: 0.82, wBelt: 0.89, yRoof: 0.86, wRoof: 0.73, crown: 0.03 },
          { z: -0.92, yBot: 0.23, wBot: 0.89, yMid: 0.56, wMid: 0.95, yBelt: 0.88, wBelt: 0.89, yRoof: 0.94, wRoof: 0.71, crown: 0.035 },
          { z: -0.35, yBot: 0.23, wBot: 0.89, yMid: 0.56, wMid: 0.95, yBelt: 0.90, wBelt: 0.89, yRoof: 1.36, wRoof: 0.63, crown: 0.045 },
          { z:  0.80, yBot: 0.24, wBot: 0.90, yMid: 0.58, wMid: 0.96, yBelt: 0.92, wBelt: 0.90, yRoof: 1.34, wRoof: 0.63, crown: 0.045 },
          { z:  1.52, yBot: 0.25, wBot: 0.90, yMid: 0.59, wMid: 0.96, yBelt: 0.94, wBelt: 0.90, yRoof: 0.97, wRoof: 0.71, crown: 0.035 },
          { z:  2.15, yBot: 0.27, wBot: 0.84, yMid: 0.59, wMid: 0.91, yBelt: 0.91, wBelt: 0.85, yRoof: 0.93, wRoof: 0.69, crown: 0.025 },
          { z:  2.35, yBot: 0.30, wBot: 0.76, yMid: 0.56, wMid: 0.84, yBelt: 0.84, wBelt: 0.78, yRoof: 0.86, wRoof: 0.62, crown: 0.015 }
        ];
        rearZ = 2.36; frontZ = -2.36; ty = 0.72; wr = 0.35; tw = 0.82; rGlassStart = 4; rGlassEnd = 5;
      }

      // Clean Split-Normal Body + Flush Glass
      car.add(createCleanCarBodyGroup(THREE, stations, paintMat));
      car.add(new THREE.Mesh(createConformalGlassGeo(THREE, stations, rGlassStart, rGlassEnd, 5, 7, 0.013, 0.86), glassMat));
      car.add(new THREE.Mesh(createConformalGlassGeo(THREE, stations, fGlassStart, fGlassEnd, 5, 7, 0.013, 0.86), glassMat));
      car.add(new THREE.Mesh(createConformalGlassGeo(THREE, stations, fGlassEnd, rGlassStart, 3, 5, 0.012, 1.0), glassMat));
      car.add(new THREE.Mesh(createConformalGlassGeo(THREE, stations, fGlassEnd, rGlassStart, 7, 9, 0.012, 1.0), glassMat));

      // Model-Specific Real 3D Rear Details (Full LED bar on Crossover, Spare on SUV, Lip+Diffuser on Coupe/Sedan)
      if (kind === 'crossover') {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.075, 0.04), tailMat);
        bar.position.set(0, ty, rearZ); car.add(bar);
        const skid = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.14, 0.08), chromeMat);
        skid.position.set(0, 0.42, rearZ - 0.02); car.add(skid);
      } else {
        const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.12, 0.05), tailMat); tlL.position.set(-0.50, ty, rearZ);
        const tlR = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.12, 0.05), tailMat); tlR.position.set(0.50, ty, rearZ);
        const rvL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.055), revMat); rvL.position.set(-0.42, ty - 0.02, rearZ);
        const rvR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.055), revMat); rvR.position.set(0.42, ty - 0.02, rearZ);
        const cBar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.025, 0.03), chromeMat); cBar.position.set(0, ty, rearZ);
        car.add(tlL, tlR, rvL, rvR, cBar);
        if (kind === 'suv') {
          const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.22, 18), trimMat);
          sp.rotation.x = Math.PI / 2; sp.position.set(0, 1.02, rearZ + 0.10);
          car.add(sp);
        } else {
          const diffB = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.14, 0.08), trimMat);
          diffB.position.set(0, 0.36, rearZ - 0.02); car.add(diffB);
        }
      }

      const bGlowL = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.redGlowTex, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.40 }));
      bGlowL.position.set(-0.52, ty, rearZ + 0.07); bGlowL.scale.set(0.62, 0.34, 1);
      const bGlowR = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.redGlowTex, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.40 }));
      bGlowR.position.set(0.52, ty, rearZ + 0.07); bGlowR.scale.set(0.62, 0.34, 1);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.11), new THREE.MeshBasicMaterial({ color: 0xF8FAFC }));
      plate.position.set(0, ty - 0.14, rearZ + 0.015);
      const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.10, 0.05), headMat); hlL.position.set(-0.50, ty - 0.04, frontZ);
      const hlR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.10, 0.05), headMat); hlR.position.set(0.50, ty - 0.04, frontZ);
      car.add(bGlowL, bGlowR, plate, hlL, hlR);

      // Tucked Wheels + Dark Wheel Wells
      const wellMat = new THREE.MeshBasicMaterial({ color: 0x08090C });
      [[-tw, wr, -wz], [tw, wr, -wz], [-tw, wr, wz], [tw, wr, wz]].forEach(p => {
        const well = new THREE.Mesh(new THREE.CylinderGeometry(wr + 0.05, wr + 0.05, 0.22, 12), wellMat);
        well.rotation.z = Math.PI / 2; well.position.set(p[0] * 0.92, p[1] + 0.03, p[2]);
        car.add(well);
        const wh = this.buildWheel(THREE, wr, 0.23, false);
        wh.position.set(p[0], p[1], p[2]);
        car.add(wh);
      });
      return car;
    },

    spawnBot(zPos) {
      const archetypes = [
        { kind: 'sedan',     color: 0xDCE2EC },
        { kind: 'sedan',     color: 0x1D4ED8 },
        { kind: 'sedan',     color: 0x222732 },
        { kind: 'crossover', color: 0x706963 },
        { kind: 'crossover', color: 0xECEFF4 },
        { kind: 'suv',       color: 0x424750 },
        { kind: 'coupe',     color: 0xE2A418 }
      ];
      const pick = archetypes[Math.floor(Math.random() * archetypes.length)];
      const laneIdx = Math.floor(Math.random() * 4);
      const speed = 11 + Math.random() * 10;
      const bot = {
        kind: pick.kind, laneIdx, x: LANES[laneIdx], z: zPos,
        speed, baseSpeed: speed, color: pick.color, mesh: null, hitCooldown: 0
      };
      if (this.useThree && this.scene) {
        bot.mesh = this.buildBotCarMesh(pick.kind, pick.color);
        bot.mesh.position.set(bot.x, 0, bot.z);
        this.scene.add(bot.mesh);
      }
      this.bots.push(bot);
    },

    spawnRoadEvent(zPos) {
      const types = ['traffic_light', 'speed_40', 'speed_60', 'speed_80', 'roadworks', 'narrow', 'tire', 'stop_sign', 'crosswalk'];
      const type = types[Math.floor(Math.random() * types.length)];
      const ev = {
        type, z: zPos, passed: false, stoppedOk: false,
        blockedLane: Math.random() < 0.5 ? 0 : 3,
        tireLane: Math.floor(Math.random() * 4),
        lightState: 'red', lightTimer: 4.5 + Math.random() * 2.5,
        mesh: null, lightMeshes: null, beaconMesh: null, pedMesh: null, pedDir: 1
      };

      if (this.useThree && this.scene) {
        const THREE = window.THREE;
        const grp = new THREE.Group();
        grp.position.set(0, 0, zPos);

        const poleMat = new THREE.MeshStandardMaterial({ color: 0x8E97A4, metalness: 0.65, roughness: 0.35 });
        const coneMat = new THREE.MeshStandardMaterial({ color: 0xFF5500, roughness: 0.45 });
        const barStripeMat = new THREE.MeshStandardMaterial({ map: this.barrierTex, roughness: 0.55 });

        if (type === 'traffic_light') {
          const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 6.4, 8), poleMat); pL.position.set(-ROAD_HALF_W, 3.2, 0);
          const pR = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 6.4, 8), poleMat); pR.position.set(ROAD_HALF_W, 3.2, 0);
          const beam = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF_W * 2 + 0.6, 0.32, 0.32), poleMat); beam.position.set(0, 6.1, 0);
          grp.add(pL, pR, beam);

          const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.3, 0.55), new THREE.MeshStandardMaterial({ color: 0x151821 }));
          box.position.set(0, 5.4, 0.25); grp.add(box);

          const mRed = new THREE.MeshBasicMaterial({ color: 0xFF1A35 });
          const mYel = new THREE.MeshBasicMaterial({ color: 0x332900 });
          const mGrn = new THREE.MeshBasicMaterial({ color: 0x003318 });
          const lR = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 12), mRed); lR.position.set(0, 6.1, 0.53);
          const lY = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 12), mYel); lY.position.set(0, 5.4, 0.53);
          const lG = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 12), mGrn); lG.position.set(0, 4.7, 0.53);
          grp.add(lR, lY, lG);
          ev.lightMeshes = { r: mRed, y: mYel, g: mGrn };

          const stopLine = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF_W * 2 - 0.5, 0.78), new THREE.MeshBasicMaterial({ color: 0xE8ECF2 }));
          stopLine.rotation.x = -Math.PI / 2; stopLine.position.set(0, 0.025, 4.0);
          grp.add(stopLine);
        } else if (type.startsWith('speed_') || type === 'stop_sign' || type === 'crosswalk') {
          const signKind = type.startsWith('speed_') ? 'speed' : (type === 'stop_sign' ? 'stop' : 'crosswalk');
          const lbl = type.startsWith('speed_') ? type.split('_')[1] : '';
          const sTex = new THREE.CanvasTexture(makeSignTexture(signKind, lbl));
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.2, 8), poleMat); pole.position.set(ROAD_HALF_W + 0.3, 2.1, 0);
          const board = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 1.65), new THREE.MeshBasicMaterial({ map: sTex, transparent: true }));
          board.position.set(ROAD_HALF_W + 0.3, 3.6, 0.12);
          grp.add(pole, board);

          if (type === 'stop_sign') {
            const stopLine = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF_W * 2 - 0.5, 0.72), new THREE.MeshBasicMaterial({ color: 0xE8ECF2 }));
            stopLine.rotation.x = -Math.PI / 2; stopLine.position.set(0, 0.025, 3.5);
            grp.add(stopLine);
          }
          if (type === 'crosswalk') {
            for (let s = -5; s <= 5; s += 1.25) {
              const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 3.4), new THREE.MeshBasicMaterial({ color: 0xE8ECF2 }));
              stripe.rotation.x = -Math.PI / 2; stripe.position.set(s, 0.025, 0);
              grp.add(stripe);
            }
            const ped = new THREE.Group();
            const pBody = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 1.15, 8), new THREE.MeshStandardMaterial({ color: 0x2563EB })); pBody.position.y = 0.85;
            const pHead = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), new THREE.MeshStandardMaterial({ color: 0xFCD3B5 })); pHead.position.y = 1.62;
            ped.add(pBody, pHead); ped.position.set(-5.8, 0, 0);
            grp.add(ped); ev.pedMesh = ped;
          }
        } else if (type === 'roadworks') {
          const sTex = new THREE.CanvasTexture(makeSignTexture('roadworks', ''));
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.9, 8), poleMat); pole.position.set(ROAD_HALF_W + 0.3, 1.95, 10);
          const board = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({ map: sTex, transparent: true }));
          board.position.set(ROAD_HALF_W + 0.3, 3.4, 10.12); grp.add(pole, board);

          const bx = LANES[ev.blockedLane];
          const barrier = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.0, 0.48), barStripeMat);
          barrier.position.set(bx, 0.5, 0); barrier.castShadow = true;
          const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), new THREE.MeshBasicMaterial({ color: 0xFFAE00 }));
          beacon.position.set(bx, 1.15, 0); ev.beaconMesh = beacon;
          grp.add(barrier, beacon);
          for (let c = 0; c < 4; c++) {
            const cone = new THREE.Mesh(new THREE.ConeGeometry(0.30, 0.85, 10), coneMat);
            cone.position.set(bx + (ev.blockedLane === 0 ? 1.1 : -1.1), 0.42, 6 - c * 4);
            grp.add(cone);
          }
        } else if (type === 'narrow') {
          const sTex = new THREE.CanvasTexture(makeSignTexture('narrow', ''));
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.9, 8), poleMat); pole.position.set(ROAD_HALF_W + 0.3, 1.95, 12);
          const board = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({ map: sTex, transparent: true }));
          board.position.set(ROAD_HALF_W + 0.3, 3.4, 12.12); grp.add(pole, board);

          [-4.75, 4.75].forEach(bx => {
            const wall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.98, 12.5), barStripeMat);
            wall.position.set(bx, 0.49, -4); wall.castShadow = true;
            grp.add(wall);
            const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.8, 10), coneMat);
            c1.position.set(bx * 0.72, 0.4, 4.0);
            grp.add(c1);
          });
        } else if (type === 'tire') {
          const tx = LANES[ev.tireLane];
          const tire = new THREE.Mesh(
            new THREE.TorusGeometry(0.56, 0.25, 14, 24),
            new THREE.MeshStandardMaterial({ color: 0x15171C, roughness: 0.9 })
          );
          tire.rotation.x = Math.PI / 2; tire.position.set(tx, 0.27, 0); tire.castShadow = true;
          grp.add(tire);
        }

        this.scene.add(grp);
        ev.mesh = grp;
      }
      this.events.push(ev);
    },

    showBanner(text, kind) {
      const el = document.getElementById('hud-rule-banner');
      if (!el) return;
      el.textContent = text;
      el.className = 'hud-rule-banner show ' + (kind || '');
      this.state.bannerTimer = 3.0;
    },

    recordViolation(msg, penalty) {
      const s = this.getSettings();
      this.state.violations += 1;
      this.state.score = Math.max(0, this.state.score - (penalty || 80));
      this.showBanner('⚠️ ' + msg, 'violation');
      this.sound.violation(s.soundEngine, s.soundMaster);
      if (window.vibrateDevice) window.vibrateDevice([70, 40, 70]);
    },

    recordGood(msg, bonus) {
      const s = this.getSettings();
      this.state.score += (bonus || 40);
      this.showBanner('✅ ' + msg, 'good');
      this.sound.good(s.soundEngine, s.soundMaster);
    },

    loop(now) {
      if (!this.active) return;
      this.rafId = requestAnimationFrame(t => this.loop(t));
      const dt = Math.min(0.05, (now - this.state.lastTime) / 1000);
      this.state.lastTime = now;
      if (!this.paused) this.update(dt, now);
      this.render();
    },

    update(dt, now) {
      const st = this.state;
      const cfg = this.getSettings();

      let gas = st.gasPressed || this.keys['ArrowUp'] || this.keys['KeyW'];
      let brake = st.brakePressed || this.keys['ArrowDown'] || this.keys['KeyS'] || this.keys['Space'];
      let steer = st.steerInput;
      if (this.keys['ArrowLeft'] || this.keys['KeyA']) steer = -1;
      if (this.keys['ArrowRight'] || this.keys['KeyD']) steer = 1;
      if (cfg.ctrlScheme === 'gyro' && Math.abs(this.gyroTilt) > 0.06) {
        steer = Math.max(-1, Math.min(1, this.gyroTilt * 1.6));
      }

      const maxSpeedMs = 50;
      if (gas) st.speed = Math.min(maxSpeedMs, st.speed + 15.5 * dt);
      else if (brake) st.speed = Math.max(0, st.speed - 27.0 * dt);
      else st.speed = Math.max(0, st.speed - 3.6 * dt);

      const targetPitch = gas ? 0.020 : (brake && st.speed > 1 ? -0.026 : 0);
      st.chassisPitch += (targetPitch - st.chassisPitch) * Math.min(1, dt * 8);

      const sens = cfg.ctrlSens || 1.0;
      const steerFactor = Math.min(1, st.speed / 4.5);
      st.vx = steer * 8.6 * sens * steerFactor;
      st.x += st.vx * dt;
      st.x = Math.max(-ROAD_HALF_W + 1.15, Math.min(ROAD_HALF_W - 1.15, st.x));

      const dz = st.speed * dt;
      st.distanceM += dz;
      st.roadOffset += dz;
      const speedKmh = st.speed * 3.6;

      if (speedKmh > 12 && speedKmh <= st.speedLimit + 5) st.score += dt * 4.5;

      if (st.speedViolationCooldown > 0) st.speedViolationCooldown -= dt;
      if (speedKmh > st.speedLimit + 8 && st.speedViolationCooldown <= 0) {
        this.recordViolation(`Превышение! Лимит ${st.speedLimit} км/ч (-60)`, 60);
        st.speedViolationCooldown = 5.5;
      }

      if (st.bannerTimer > 0) {
        st.bannerTimer -= dt;
        if (st.bannerTimer <= 0) {
          const el = document.getElementById('hud-rule-banner');
          if (el) el.classList.remove('show');
        }
      }

      st.nextEventZ += dz;
      if (st.nextEventZ >= 0) {
        this.spawnRoadEvent(-155);
        st.nextEventZ = -95 - Math.random() * 52;
      }

      let activeRedLightZ = null;
      const blinkOn = Math.floor(now / 320) % 2 === 0;
      for (let i = this.events.length - 1; i >= 0; i--) {
        const ev = this.events[i];
        ev.z += dz;
        if (ev.mesh) ev.mesh.position.z = ev.z;
        if (ev.beaconMesh) ev.beaconMesh.material.color.setHex(blinkOn ? 0xFFAE00 : 0x452200);
        if (ev.pedMesh) {
          ev.pedMesh.position.x += ev.pedDir * dt * 1.4;
          if (ev.pedMesh.position.x > -3.5) ev.pedDir = -1;
          if (ev.pedMesh.position.x < -6.1) ev.pedDir = 1;
        }

        if (ev.type === 'traffic_light') {
          ev.lightTimer -= dt;
          if (ev.lightTimer <= 0) {
            if (ev.lightState === 'red') { ev.lightState = 'green'; ev.lightTimer = 6.5; }
            else if (ev.lightState === 'green') { ev.lightState = 'yellow'; ev.lightTimer = 1.6; }
            else { ev.lightState = 'red'; ev.lightTimer = 5.2; }
          }
          if (ev.lightMeshes) {
            ev.lightMeshes.r.color.setHex(ev.lightState === 'red' ? 0xFF1A35 : 0x33050A);
            ev.lightMeshes.y.color.setHex(ev.lightState === 'yellow' ? 0xFFD100 : 0x332900);
            ev.lightMeshes.g.color.setHex(ev.lightState === 'green' ? 0x00FF7F : 0x003318);
          }
          if (ev.lightState === 'red' && ev.z < 5) activeRedLightZ = ev.z;
          if (!ev.warned && ev.z > -50 && ev.z < -25 && ev.lightState === 'red') { ev.warned = true; this.showBanner('🔴 Красный светофор! Остановитесь', ''); }
          if (!ev.stoppedOk && ev.lightState === 'red' && ev.z > -10 && ev.z < 4.5 && speedKmh < 3) { ev.stoppedOk = true; this.recordGood('Остановка на красный (+60)', 60); }
          if (!ev.passed && ev.z >= 2.2) {
            ev.passed = true;
            if (ev.lightState === 'red') this.recordViolation('Проезд на красный! (-100)', 100);
            else if (ev.stoppedOk) this.recordGood('Проезд на зелёный (+40)', 40);
          }
        }

        if (ev.type.startsWith('speed_') && !ev.passed && ev.z >= 0) {
          ev.passed = true;
          const lim = parseInt(ev.type.split('_')[1], 10);
          st.speedLimit = lim;
          this.showBanner(`🚧 Ограничение скорости ${lim} км/ч`, '');
        }

        if (ev.type === 'stop_sign') {
          if (!ev.warned && ev.z > -48 && ev.z < -22) { ev.warned = true; this.showBanner('🛑 Знак STOP (2.5)! Полная остановка', ''); }
          if (!ev.stoppedOk && ev.z > -9 && ev.z < 4.2 && speedKmh < 3.5) { ev.stoppedOk = true; this.recordGood('Знак STOP выполнен (+60)', 60); }
          if (!ev.passed && ev.z >= 2.5) { ev.passed = true; if (!ev.stoppedOk) this.recordViolation('Нет остановки на STOP! (-90)', 90); }
        }

        if (ev.type === 'crosswalk' && !ev.passed && ev.z >= 0) {
          ev.passed = true;
          if (speedKmh <= 55) this.recordGood('Переход пройден чисто (+30)', 30);
          else this.recordViolation('Скорость на переходе! (-50)', 50);
        }

        if (ev.type === 'roadworks') {
          if (!ev.warned && ev.z > -52 && ev.z < -25) { ev.warned = true; this.showBanner('⚠️ Ремонт дороги (1.23)! Объезжайте', ''); }
          if (!ev.passed && Math.abs(ev.z) < 2.3) {
            const bx = LANES[ev.blockedLane];
            if (Math.abs(st.x - bx) < 1.95) { ev.passed = true; st.speed *= 0.22; this.recordViolation('Наезд на ограждение ремонта! (-100)', 100); }
            else if (ev.z > 1.2) { ev.passed = true; if (speedKmh <= 55) this.recordGood('Ремонт объехан грамотно (+50)', 50); }
          }
        }

        if (ev.type === 'narrow') {
          if (!ev.warned && ev.z > -55 && ev.z < -28) { ev.warned = true; this.showBanner('⚠️ Сужение дороги (1.18)! Перестройтесь в центр', ''); }
          if (!ev.passed && ev.z > -9 && ev.z < 3) {
            if (Math.abs(st.x) > 3.15) {
              ev.passed = true; st.speed *= 0.35; st.x = Math.sign(st.x) * 2.5;
              this.recordViolation('Задели барьер сужения! (-80)', 80);
            }
          } else if (!ev.passed && ev.z >= 3.5) { ev.passed = true; this.recordGood('Сужение пройдено (+45)', 45); }
        }

        if (ev.type === 'tire') {
          if (!ev.warned && ev.z > -46 && ev.z < -22) { ev.warned = true; this.showBanner('🛞 Колесо на дороге! Объезжайте', ''); }
          if (!ev.passed && Math.abs(ev.z) < 1.9) {
            const tx = LANES[ev.tireLane];
            if (Math.abs(st.x - tx) < 1.38) { ev.passed = true; st.speed *= 0.38; this.recordViolation('Наезд на колесо! (-75)', 75); }
          } else if (!ev.passed && ev.z >= 2.2) { ev.passed = true; this.recordGood('Препятствие объехано (+40)', 40); }
        }

        if (ev.z > 30) { if (ev.mesh && this.scene) this.scene.remove(ev.mesh); this.events.splice(i, 1); }
      }

      for (const bot of this.bots) {
        if (bot.hitCooldown > 0) bot.hitCooldown -= dt;
        let targetBotSpeed = bot.baseSpeed;
        if (activeRedLightZ !== null && bot.z < activeRedLightZ + 12 && bot.z > activeRedLightZ - 2) targetBotSpeed = 0;
        bot.speed += (targetBotSpeed - bot.speed) * Math.min(1, dt * 4);
        bot.z += (st.speed - bot.speed) * dt;

        if (bot.z > 28 || bot.z < -280) {
          bot.z = -185 - Math.random() * 85;
          bot.laneIdx = Math.floor(Math.random() * 4);
          bot.x = LANES[bot.laneIdx];
          bot.baseSpeed = 11 + Math.random() * 10;
        }
        if (bot.mesh) bot.mesh.position.set(bot.x, 0, bot.z);

        if (bot.hitCooldown <= 0 && Math.abs(bot.z) < 4.35 && Math.abs(bot.x - st.x) < 1.82) {
          bot.hitCooldown = 2.0; st.speed *= 0.24;
          this.recordViolation('ДТП! Столкновение (-120)', 120);
        }
      }

      if (this.useThree && this.roadTex) {
        this.roadTex.offset.y = (st.roadOffset * 0.076) % 1;
        if (this.groundTex) this.groundTex.offset.y = (st.roadOffset * 0.105) % 1;

        const totalChunkSpan = this.sceneryChunks.length * 46;
        for (const ch of this.sceneryChunks) {
          ch.mesh.position.z += dz;
          if (ch.mesh.position.z > 46) ch.mesh.position.z -= totalChunkSpan;
        }

        if (this.playerCar) {
          this.playerCar.position.x = st.x;
          this.playerCar.rotation.x = st.chassisPitch;
          this.playerCar.rotation.z = -steer * 0.045 * steerFactor;
          this.playerCar.rotation.y = -steer * 0.068 * steerFactor;
        }
        for (let i = 0; i < this.playerWheels.length; i++) {
          this.playerWheels[i].rotation.x -= dz / 0.37;
          if (i < 2) this.playerWheels[i].rotation.y = -steer * 0.25;
        }
        // Dynamic 3D LED & Bloom Brake Light Flare
        for (const lm of this.brakeLedMats) lm.color.setHex(brake ? 0xFF3A3A : 0xEB151E);
        for (const h of this.brakeHalos) {
          h.material.opacity = brake ? 0.92 : 0.38;
          const sc = brake ? 1.25 : 0.85;
          h.scale.set(sc, sc * 0.54, 1);
        }
        if (this.thirdBrakeLight) this.thirdBrakeLight.material.color.setHex(brake ? 0xFF1A35 : 0x3A040A);

        const targetFov = 52 + (speedKmh / 180) * 13;
        this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
        this.camera.updateProjectionMatrix();

        // Tightly Centered Chase Camera (keeps CLS 63 / G 63 dead-center even in rightmost lane!)
        if (st.camMode === 'hood') {
          const hy = st.carModel === 'g63' ? 1.62 : 1.32;
          this.camera.position.set(st.x, hy, -0.55);
          this.camera.lookAt(st.x + steer * 1.6, hy - 0.18, -32);
        } else {
          const cy = st.carModel === 'g63' ? 2.55 : 2.04;
          const cz = st.carModel === 'g63' ? 6.95 : 6.45;
          this.camera.position.x += (st.x * 0.98 - this.camera.position.x) * Math.min(1, dt * 10);
          this.camera.position.y = cy;
          this.camera.position.z = cz + st.speed * 0.020;
          this.camera.lookAt(st.x * 0.95, 1.06, -24);
        }
      }

      const rpmRatio = this.sound.updateEngine(speedKmh, gas, cfg.soundEngine, cfg.soundMaster);
      this.updateHUD(speedKmh, rpmRatio);
    },

    updateHUD(speedKmh, rpmRatio) {
      const sVal = Math.round(speedKmh);
      const elSpeed = document.getElementById('hud-speed');
      const elGear = document.getElementById('hud-gear');
      const elScore = document.getElementById('hud-score');
      const elDist = document.getElementById('hud-dist');
      const elLim = document.getElementById('hud-limit');
      const elNeedle = document.getElementById('hud-rpm-needle');
      if (elSpeed) elSpeed.textContent = sVal;
      if (elGear) elGear.textContent = sVal < 2 ? 'P' : (sVal < 32 ? 'M1' : sVal < 62 ? 'M2' : sVal < 92 ? 'M3' : sVal < 122 ? 'M4' : sVal < 155 ? 'M5' : 'M6');
      if (elScore) elScore.textContent = Math.max(0, Math.round(this.state.score));
      if (elDist) elDist.textContent = (this.state.distanceM / 1000).toFixed(2) + ' KM';
      if (elLim) elLim.textContent = this.state.speedLimit;
      if (elNeedle) {
        const deg = -125 + Math.min(1, rpmRatio) * 245;
        elNeedle.style.transform = `translateX(-50%) rotate(${deg.toFixed(1)}deg)`;
      }
    },

    render() {
      if (this.useThree && this.renderer && this.scene && this.camera) this.renderer.render(this.scene, this.camera);
      else if (this.ctx2d) this.renderOfflineFallback();
    },

    renderOfflineFallback() {
      const ctx = this.ctx2d, w = this.canvas.width, h = this.canvas.height;
      const horizon = h * 0.44;
      const sky = ctx.createLinearGradient(0, 0, 0, horizon);
      sky.addColorStop(0, '#1A2B4C'); sky.addColorStop(0.55, '#A86E78'); sky.addColorStop(1, '#FFE0A3');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, w, horizon);
      ctx.fillStyle = '#3B4D2B'; ctx.fillRect(0, horizon, w, h - horizon);
      ctx.fillStyle = '#2A2D35';
      ctx.beginPath(); ctx.moveTo(w*0.42, horizon); ctx.lineTo(w*0.58, horizon); ctx.lineTo(w*0.92, h); ctx.lineTo(w*0.08, h); ctx.fill();
    },

    toggleCamera() {
      this.state.camMode = this.state.camMode === 'chase' ? 'hood' : 'chase';
      this.showBanner(this.state.camMode === 'hood' ? '📷 Камера: Капот' : '📷 Камера: От 3-го лица', '');
    },
    togglePause() {
      this.paused = !this.paused;
      this.showBanner(this.paused ? '⏸ Пауза' : '▶️ Поехали!', '');
    },
    honk() {
      const s = this.getSettings();
      this.sound.horn(s.soundEngine, s.soundMaster);
    },
    updateControlVisibility() {
      const mode = this.getSettings().ctrlScheme || 'wheel';
      const wEl = document.getElementById('ctrl-wheel-pad');
      const aEl = document.getElementById('ctrl-arrows-pad');
      if (wEl) wEl.style.display = mode === 'wheel' ? 'flex' : 'none';
      if (aEl) aEl.style.display = mode === 'arrows' ? 'flex' : 'none';
    },
    bindControls() {
      if (this._bound) return;
      this._bound = true;
      window.addEventListener('keydown', e => {
        this.keys[e.code] = true;
        if (this.active && e.code === 'KeyH') this.honk();
        if (this.active && e.code === 'KeyC') this.toggleCamera();
      });
      window.addEventListener('keyup', e => { this.keys[e.code] = false; });
      window.addEventListener('resize', () => { if (this.active) this.resize(); });
      window.addEventListener('deviceorientation', e => {
        if (e.gamma !== null) this.gyroTilt = Math.max(-1, Math.min(1, e.gamma / 28));
      });

      const pad = document.getElementById('ctrl-wheel-pad');
      const wheelSvg = document.getElementById('steering-wheel-svg');
      if (pad) {
        let dragging = false;
        const handleMove = (clientX) => {
          const rect = pad.getBoundingClientRect();
          const val = Math.max(-1, Math.min(1, (clientX - (rect.left + rect.width / 2)) / (rect.width * 0.45)));
          this.state.steerInput = val;
          if (wheelSvg) wheelSvg.style.transform = `rotate(${val * 105}deg)`;
        };
        const resetWheel = () => {
          dragging = false; this.state.steerInput = 0;
          if (wheelSvg) wheelSvg.style.transform = 'rotate(0deg)';
        };
        pad.addEventListener('pointerdown', e => { dragging = true; pad.setPointerCapture(e.pointerId); handleMove(e.clientX); });
        pad.addEventListener('pointermove', e => { if (dragging) handleMove(e.clientX); });
        pad.addEventListener('pointerup', resetWheel);
        pad.addEventListener('pointercancel', resetWheel);
      }

      const bindHold = (id, onDown, onUp) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('pointerdown', e => { e.preventDefault(); el.classList.add('pressed'); onDown(); });
        const up = () => { el.classList.remove('pressed'); onUp(); };
        el.addEventListener('pointerup', up);
        el.addEventListener('pointerleave', up);
        el.addEventListener('pointercancel', up);
      };
      bindHold('btn-steer-left', () => { this.state.steerInput = -1; }, () => { if (this.state.steerInput < 0) this.state.steerInput = 0; });
      bindHold('btn-steer-right', () => { this.state.steerInput = 1; }, () => { if (this.state.steerInput > 0) this.state.steerInput = 0; });
      bindHold('btn-pedal-gas', () => { this.state.gasPressed = true; }, () => { this.state.gasPressed = false; });
      bindHold('btn-pedal-brake', () => { this.state.brakePressed = true; }, () => { this.state.brakePressed = false; });
    }
  };
})();
