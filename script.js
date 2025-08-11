document.addEventListener('DOMContentLoaded', () => {

    // ===================================================================
    // SETUP GERAL E CONTROLE DAS ABAS
    // ===================================================================
    const tabSchematic = document.getElementById('tab-schematic');
    const tabTline = document.getElementById('tab-tline');
    const workspaceSchematic = document.getElementById('schematic-workspace');
    const workspaceTline = document.getElementById('tline-workspace');

    let tlineWorkspaceInitialized = false;

    function switchTab(tabToShow) {
        if (tabToShow === 'schematic') {
            tabSchematic.classList.add('active');
            tabTline.classList.remove('active');
            workspaceSchematic.style.display = 'flex';
            workspaceTline.style.display = 'none';
        } else if (tabToShow === 'tline') {
            tabTline.classList.add('active');
            tabSchematic.classList.remove('active');
            workspaceTline.style.display = 'flex';
            workspaceSchematic.style.display = 'none';

            if (!tlineWorkspaceInitialized) {
                setTimeout(initTlineAnalysis, 50);
            }
        }
    }

    tabSchematic.addEventListener('click', () => switchTab('schematic'));
    tabTline.addEventListener('click', () => switchTab('tline'));

    // Objeto de ajuda para números complexos (CORRIGIDO)
    const Complex = {
        add: (a, b) => ({ re: a.re + b.re, im: a.im + b.im }),
        sub: (a, b) => ({ re: a.re - b.re, im: a.im - b.im }),
        mul: (a, b) => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re }),
        div: (a, b) => { const d = b.re * b.re + b.im * b.im; if (d === 0) return { re: Infinity, im: Infinity }; return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d }; },
        abs: (a) => Math.sqrt(a.re * a.re + a.im * a.im),
        angle: (a) => Math.atan2(a.im, a.re),
        toString: (a) => `${a.re.toFixed(2)} ${a.im < 0 ? '-' : '+'} j${Math.abs(a.im).toFixed(2)} Ω`
    };
    const C0 = 299792458;


    // ===================================================================
    // LÓGICA DA ABA 1: EDITOR DE CIRCUITO
    // ===================================================================
    (function initSchematicEditor() {
        const canvas = document.getElementById('schematic-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        let components = []; let wires = []; let compCounters = { R: 1, C: 1, L: 1, V: 1, TL: 1, Z: 1, GND: 1 }; let currentTool = null; let wireStartTerminal = null; let historyStack = []; let plotChart = null; let isDragging = false; let componentToDrag = null; let dragOffsetX = 0, dragOffsetY = 0; let hasDragged = false; 
        let isSimulating = false;
        const resizeCanvas = () => { setTimeout(() => { if(canvas.offsetWidth > 0){ canvas.width = canvas.offsetWidth; canvas.height = canvas.offsetHeight; draw(); }}, 10); }
        window.addEventListener('resize', resizeCanvas); resizeCanvas();
        class Terminal { constructor(parent, x, y) { this.parent = parent; this.x = x; this.y = y; this.radius = 5; } }
        class GraphicalComponent {
            constructor(type, name, x, y, properties = {}) { this.type = type; this.name = name; this.x = x; this.y = y; this.properties = properties; this.rotation = 0; this.terminals = []; this.createBaseTerminals(); this.updateTerminals(); }
            createBaseTerminals() { if (this.type === 'GND') this.terminals.push(new Terminal(this, 0, 0)); else { this.terminals.push(new Terminal(this, 0, 0)); this.terminals.push(new Terminal(this, 0, 0)); } }
            updateTerminals() { const a = this.rotation * Math.PI / 180; const s = (this.type === 'TL' || this.type === 'Z') ? 40 : 30; if (this.type==='GND') { this.terminals[0].x=this.x; this.terminals[0].y=this.y-10; } else { const dx=Math.cos(a)*s; const dy=Math.sin(a)*s; this.terminals[0].x=this.x-dx; this.terminals[0].y=this.y-dy; this.terminals[1].x=this.x+dx; this.terminals[1].y=this.y+dy; } }
            rotate() { this.rotation = (this.rotation + 90) % 360; this.updateTerminals(); }
            draw(ctx) { ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this.rotation*Math.PI/180); ctx.strokeStyle='black'; ctx.fillStyle='black'; ctx.lineWidth=2; switch(this.type){ case 'R':ctx.strokeRect(-20,-10,40,20);break; case 'C':ctx.beginPath();ctx.moveTo(-5,-15);ctx.lineTo(-5,15);ctx.moveTo(5,-15);ctx.lineTo(5,15);ctx.stroke();break; case 'L':ctx.beginPath();ctx.arc(-15,0,10,-Math.PI/2,Math.PI/2);ctx.arc(0,0,10,-Math.PI/2,Math.PI/2);ctx.arc(15,0,10,-Math.PI/2,Math.PI/2);ctx.stroke();break; case 'V':ctx.beginPath();ctx.arc(0,0,15,0,2*Math.PI);ctx.stroke();ctx.font='12px Arial';ctx.textAlign='center';ctx.fillText('+',0,-5);ctx.fillText('-',0,12);break; case 'GND':ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(0,0);ctx.moveTo(-15,0);ctx.lineTo(15,0);ctx.moveTo(-10,5);ctx.lineTo(10,5);ctx.moveTo(-5,10);ctx.lineTo(5,10);ctx.stroke();break; case 'TL':ctx.strokeRect(-30,-12,60,24);ctx.font='bold 14px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('TL',0,0);break; case 'Z':ctx.strokeRect(-25,-12,50,24);ctx.font='bold 16px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('Z',0,0);break;} ctx.restore(); this.terminals.forEach(t=>{ctx.fillStyle='blue';ctx.beginPath();ctx.arc(t.x,t.y,t.radius,0,2*Math.PI);ctx.fill();}); ctx.fillStyle='black';ctx.font='12px Arial';ctx.textAlign='center';const o=(this.rotation%180===0)?-35:-45;let l=this.name;if(this.type!=='GND'){if(this.type==='TL')l+=` (${this.properties.Z0}Ω, ${this.properties.L}m)`;else if(this.type==='Z')l+=` (${this.properties.r} + j${this.properties.x} Ω)`;else l+=` (${this.properties.value})`;}ctx.fillText(l,this.x,this.y+o);}
        }
        function solveComplex(A_orig, b_orig) {
            const n = A_orig.length; const A = A_orig.map(row => row.map(c => ({...c}))); const b = b_orig.map(c => ({...c}));
            for (let i = 0; i < n; i++) { let maxRow = i; for (let k = i + 1; k < n; k++) { if (Complex.abs(A[k][i]) > Complex.abs(A[maxRow][i])) { maxRow = k; } } [A[i], A[maxRow]] = [A[maxRow], A[i]]; [b[i], b[maxRow]] = [b[maxRow], b[i]]; for (let k = i + 1; k < n; k++) { const factor = Complex.div(A[k][i], A[i][i]); if (!isFinite(factor.re) || !isFinite(factor.im)) continue; b[k] = Complex.sub(b[k], Complex.mul(factor, b[i])); for (let j = i; j < n; j++) { A[k][j] = Complex.sub(A[k][j], Complex.mul(factor, A[i][j])); } } }
            const x = Array(n).fill({ re: 0, im: 0 });
            for (let i = n - 1; i >= 0; i--) { let sum = { re: 0, im: 0 }; for (let j = i + 1; j < n; j++) { sum = Complex.add(sum, Complex.mul(A[i][j], x[j])); } const divisor = A[i][i]; if (Complex.abs(divisor) === 0) { throw new Error("Singular matrix"); } x[i] = Complex.div(Complex.sub(b[i], sum), divisor); } return x;
        }
        class MnaEngine {
            constructor(netlistText) { this.components = []; this.nodes = new Set(); this.voltageSources = []; this._parseNetlist(netlistText); }
            _parseNetlist(netlistText) { netlistText.trim().split('\n').forEach(line => { if (!line || line.startsWith('#')) return; const parts = line.split(/\s+/); const [name, type, n1_s, n2_s] = parts; const n1 = parseInt(n1_s), n2 = parseInt(n2_s); let props = {}; if (type === 'TL' || type === 'Z') { parts.slice(4).forEach(p => { const [key, val] = p.split('='); props[key] = parseFloat(val); }); } else { props = { value: parseFloat(parts[4]) }; } this.components.push({ name, type, n1, n2, properties: props }); this.nodes.add(n1); this.nodes.add(n2); if (type === 'V') { this.voltageSources.push({ name, n1, n2, value: props.value }); } }); }
            runAcAnalysis(outputNode, startFreq = 1, stopFreq = 1e6, numPoints = 100) { const nodeList = Array.from(this.nodes).filter(n => n !== 0).sort((a, b) => a - b); const nodeMap = new Map(nodeList.map((node, i) => [node, i])); const vsourceMap = new Map(this.voltageSources.map((vs, i) => [vs.name, i])); const mSize = nodeMap.size + vsourceMap.size; if (mSize === 0) return { freqs: [], vOut: [] }; const freqs = Array.from({ length: numPoints }, (_, i) => Math.pow(10, Math.log10(startFreq) + i * (Math.log10(stopFreq) - Math.log10(startFreq)) / (numPoints - 1))); const vOut = [];
                for (const freq of freqs) { const omega = 2 * Math.PI * freq; const A = Array(mSize).fill(0).map(() => Array(mSize).fill({ re: 0, im: 0 })); const b = Array(mSize).fill({ re: 0, im: 0 });
                    this.components.forEach(comp => { const idx1 = nodeMap.get(comp.n1), idx2 = nodeMap.get(comp.n2); let g = { re: 0, im: 0 };
                        switch (comp.type) { case 'R': g = { re: 1 / comp.properties.value, im: 0 }; break; case 'C': g = { re: 0, im: omega * comp.properties.value }; break; case 'L': g = { re: 0, im: (comp.properties.value === 0) ? -Infinity : -1 / (omega * comp.properties.value) }; break; case 'Z': g = Complex.div({ re: 1, im: 0 }, { re: comp.properties.r, im: comp.properties.x }); break;
                            case 'TL': { const { Z0, L, Vp } = comp.properties; const beta = omega / (Vp * C0); const sin_bl = Math.sin(beta * L); if (sin_bl === 0) { g = { re: 0, im: -Infinity }; } else { const Z_series = { re: 0, im: Z0 * sin_bl }; g = Complex.div({ re: 1, im: 0 }, Z_series); } break; }
                            case 'V': { const k = nodeMap.size + vsourceMap.get(comp.name); if (idx1 !== undefined) { A[idx1][k] = Complex.add(A[idx1][k], { re: 1, im: 0 }); A[k][idx1] = Complex.add(A[k][idx1], { re: 1, im: 0 }); } if (idx2 !== undefined) { A[idx2][k] = Complex.sub(A[idx2][k], { re: 1, im: 0 }); A[k][idx2] = Complex.sub(A[k][idx2], { re: 1, im: 0 }); } b[k] = { re: comp.properties.value, im: 0 }; return; }
                        }
                        if (idx1 !== undefined) A[idx1][idx1] = Complex.add(A[idx1][idx1], g); if (idx2 !== undefined) A[idx2][idx2] = Complex.add(A[idx2][idx2], g); if (idx1 !== undefined && idx2 !== undefined) { A[idx1][idx2] = Complex.sub(A[idx1][idx2], g); A[idx2][idx1] = Complex.sub(A[idx2][idx1], g); }
                    });
                    try { const x = solveComplex(A, b); if (outputNode !== 0 && nodeMap.has(outputNode)) { vOut.push(x[nodeMap.get(outputNode)]); } else { vOut.push({ re: 0, im: 0 }); } } catch (e) { vOut.push({ re: NaN, im: NaN }); }
                } return { freqs, vOut };
            }
        }
        const getMousePos=(e)=>{const r=canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};}
        const getClickedTerminal=(x,y)=>{for(const c of components)for(const t of c.terminals){const d=Math.sqrt((x-t.x)**2+(y-t.y)**2);if(d<t.radius+2)return t;} return null;}
        const getClickedComponent=(x,y)=>{for(let i=components.length-1;i>=0;i--){const c=components[i];const s=(c.type==='TL'||c.type==='Z')?80:60;const h=c.rotation%180===0;const w=h?s:s/2;const H=h?s/2:s;if(x>=c.x-w/2&&x<=c.x+w/2&&y>=c.y-H/2&&y<=c.y+H/2)return c;} return null;}
        const deactivateTools=()=>{document.querySelectorAll('#schematic-workspace .toolbar button.active').forEach(b=>b.classList.remove('active'));currentTool=null;canvas.style.cursor='default';}
        const drawOrthogonalWire = (ctx, t1, t2) => { const x1 = t1.x, y1 = t1.y, x2 = t2.x, y2 = t2.y, midX = (x1 + x2) / 2; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(midX, y1); ctx.lineTo(midX, y2); ctx.lineTo(x2, y2); ctx.stroke(); };
        const draw = () => { ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.strokeStyle = 'blue'; ctx.lineWidth = 1.5; wires.forEach(wire => { drawOrthogonalWire(ctx, wire.t1, wire.t2); }); components.forEach(comp => comp.draw(ctx)); };
        const handleWireDrawing=(t)=>{if(!wireStartTerminal){wireStartTerminal=t;}else{if(wireStartTerminal!==t){const w={t1:wireStartTerminal,t2:t};wires.push(w);historyStack.push({type:'add_wire',wire:w});wireStartTerminal=null;}} draw();}
        const placeComponent=(x,y)=>{const t=currentTool,n=`${t}${compCounters[t]}`;let p={};if(t==='GND'){}else if(t==='TL'){const Z0=parseFloat(prompt(`Z₀ (Ω) para ${n}:`,"50")),L=parseFloat(prompt(`Comprimento (m) para ${n}:`,"1.0")),Vp=parseFloat(prompt(`Fator de Velocidade (ex: 0.7) para ${n}:`,"0.7"));if(isNaN(Z0)||isNaN(L)||isNaN(Vp)){alert("Inválido.");return;}p={Z0,L,Vp};}else if(t==='Z'){const r=parseFloat(prompt(`Real (R) da Carga ${n} (Ω):`,"50")),x=parseFloat(prompt(`Imaginário (X) da Carga ${n} (Ω):`,"0"));if(isNaN(r)||isNaN(x)){alert("Inválido.");return;}p={r,x};}else{const v=parseFloat(prompt(`Valor para ${n}:`,"1.0"));if(isNaN(v)){alert("Inválido.");return;}p={value:v};} const c=new GraphicalComponent(t,n,x,y,p);components.push(c);historyStack.push({type:'add_component',component:c});compCounters[t]++;deactivateTools();draw();}
        const generateNetlist=()=>{if(components.length===0)return{netlist:"",error:"Nenhum componente."};let n=new Map(),c=1,v=new Set(),a=new Map();const allT=components.flatMap(c=>c.terminals);allT.forEach(t=>a.set(t,[]));wires.forEach(w=>{a.get(w.t1).push(w.t2);a.get(w.t2).push(w.t1);});let gF=false;for(const o of components){if(o.type==='GND'){gF=true;let q=[o.terminals[0]];v.add(o.terminals[0]);n.set(o.terminals[0],0);while(q.length>0){let u=q.shift();for(const x of a.get(u)){if(!v.has(x)){v.add(x);n.set(x,0);q.push(x);}}}break;}}if(!gF)return{netlist:"",error:"Precisa de um Terra (GND)!"};for(const t of allT){if(!v.has(t)){let q=[t];v.add(t);n.set(t,c);while(q.length>0){let u=q.shift();for(const x of a.get(u)){if(!v.has(x)){v.add(x);n.set(x,c);q.push(x);}}}c++;}}let s="# Netlist\n";for(const o of components){if(o.type==='GND')continue;const[t1,t2]=o.terminals;const n1=n.get(t1),n2=n.get(t2);if(o.type==='TL')s+=`${o.name} TL ${n1} ${n2} Z0=${o.properties.Z0} L=${o.properties.L} Vp=${o.properties.Vp}\n`;else if(o.type==='Z')s+=`${o.name} Z ${n1} ${n2} R=${o.properties.r} X=${o.properties.x}\n`;else s+=`${o.name} ${o.type} ${n1} ${n2} ${o.properties.value}\n`;}return{netlist:s,error:null};}
        const plotAcResults=(f,m,p)=>{if(plotChart)plotChart.destroy();const pc=document.getElementById('plot-canvas');plotChart=new Chart(pc,{type:'line',data:{labels:f,datasets:[{label:'Magnitude (dB)',data:m,borderColor:'rgba(255,99,132,1)',yAxisID:'y-magnitude',pointRadius:0,fill:false},{label:'Fase (°)',data:p,borderColor:'rgba(54,162,235,1)',yAxisID:'y-phase',pointRadius:0,fill:false}]},options:{responsive:true,maintainAspectRatio:false,scales:{x:{type:'logarithmic',title:{display:true,text:'Frequência (Hz)'}},'y-magnitude':{type:'linear',position:'left',title:{display:true,text:'Magnitude (dB)'}},'y-phase':{type:'linear',position:'right',title:{display:true,text:'Fase (°)'},grid:{drawOnChartArea:false}}}}});}
        const deleteLastComponent=()=>{if(components.length===0)return;let lastComponent=null,lastComponentIndex=-1;for(let i=components.length-1;i>=0;i--){if(components[i].type!=='GND'){lastComponent=components[i];lastComponentIndex=i;break;}}if(!lastComponent)return;const removedWires=wires.filter(w=>lastComponent.terminals.includes(w.t1)||lastComponent.terminals.includes(w.t2));wires=wires.filter(w=>!lastComponent.terminals.includes(w.t1)&&!lastComponent.terminals.includes(w.t2));components.splice(lastComponentIndex,1);historyStack.push({type:'delete_component',component:lastComponent,wires:removedWires});compCounters[lastComponent.type]--;draw();};
        const undoLastAction=()=>{if(historyStack.length===0)return;const lastAction=historyStack.pop();if(lastAction.type==='add_component'){const i=components.findIndex(c=>c===lastAction.component);if(i>-1){compCounters[components[i].type]--;components.splice(i,1);}}else if(lastAction.type==='add_wire'){const i=wires.findIndex(w=>w===lastAction.wire);if(i>-1)wires.splice(i,1);}else if(lastAction.type==='delete_component'){components.push(lastAction.component);compCounters[lastAction.component.type]++;wires.push(...lastAction.wires);}draw();};
        canvas.addEventListener('mousedown',(e)=>{const{x,y}=getMousePos(e);if(currentTool===null){const c=getClickedComponent(x,y);if(c&&!getClickedTerminal(x,y)){isDragging=true;componentToDrag=c;dragOffsetX=x-c.x;dragOffsetY=y-c.y;canvas.style.cursor='grabbing';}}hasDragged=false;});
        canvas.addEventListener('mousemove',(e)=>{if(isDragging&&componentToDrag){hasDragged=true;const{x,y}=getMousePos(e);componentToDrag.x=x-dragOffsetX;componentToDrag.y=y-dragOffsetY;componentToDrag.updateTerminals();draw();}});
        window.addEventListener('mouseup',()=>{if(isDragging){isDragging=false;componentToDrag=null;canvas.style.cursor='default';}});
        canvas.addEventListener('click',(e)=>{if(hasDragged){hasDragged=false;return;}const{x,y}=getMousePos(e);const t=getClickedTerminal(x,y);if(currentTool){placeComponent(x,y);}else if(t){handleWireDrawing(t);}});
        canvas.addEventListener('contextmenu',(e)=>{e.preventDefault();if(isDragging)return;const{x,y}=getMousePos(e);const c=getClickedComponent(x,y);if(c){c.rotate();draw();}});
        document.querySelectorAll('#schematic-workspace .toolbar button[id^="tool-"]').forEach(b=>{b.addEventListener('click',()=>{document.querySelectorAll('#schematic-workspace .toolbar button.active').forEach(btn=>btn.classList.remove('active'));b.classList.add('active');currentTool=b.id.replace('tool-','');canvas.style.cursor='crosshair';wireStartTerminal=null;});});
        document.getElementById('sim-ac').addEventListener('click', () => { if (isSimulating) { return; } isSimulating = true; document.getElementById('sim-ac').textContent = "Simulando..."; setTimeout(() => { try { const { netlist, error } = generateNetlist(); document.getElementById('netlist-textbox').value = netlist; if (error) { alert(error); return; } const outputNode = parseInt(prompt("Nó de saída para análise AC:", "1")); if (isNaN(outputNode)) return; const engine = new MnaEngine(netlist); const { freqs, vOut } = engine.runAcAnalysis(outputNode); const magnitude = vOut.map(v => 20 * Math.log10(Complex.abs(v))); const phase = vOut.map(v => Complex.angle(v) * 180 / Math.PI); plotAcResults(freqs, magnitude, phase); } catch (e) { console.error("Falha na simulação:", e); alert("Ocorreu um erro na simulação."); } finally { isSimulating = false; document.getElementById('sim-ac').textContent = "Simular AC"; } }, 50); });
        document.getElementById('sim-transient').addEventListener('click',()=>{const hU=components.some(c=>c.type==='TL'||c.type==='Z');if(hU){alert("Análise Transiente não suportada.");}else{alert("Análise Transiente não implementada.");}});
        document.getElementById('delete-last-comp').addEventListener('click', deleteLastComponent);
        document.addEventListener('keydown', (e) => { if (e.ctrlKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undoLastAction(); } });
        document.getElementById('clear-button').addEventListener('click',()=>{components=[];wires=[];compCounters={R:1,C:1,L:1,V:1,TL:1,Z:1,GND:1};historyStack=[];if(plotChart)plotChart.destroy();document.getElementById('netlist-textbox').value='';draw();});
    }());


    // ===================================================================
    // LÓGICA DA ABA 2: ANÁLISE DE LINHA DE TRANSMISSÃO
    // ===================================================================
    let tlVoltageChart = null;
    let tlCurrentChart = null;
    const tlUI = {
        lengthIn: document.getElementById('tl-length'),
        z0In: document.getElementById('tl-char-impedance'),
        vpIn: document.getElementById('tl-prop-velocity'),
        freqIn: document.getElementById('tl-source-freq'),
        zlRealIn: document.getElementById('tl-load-impedance-real'),
        zlImagIn: document.getElementById('tl-load-impedance-imag'),
        gammaOut: document.getElementById('tl-result-gamma'),
        vswrOut: document.getElementById('tl-result-vswr'),
        zinOut: document.getElementById('tl-result-zin'),
        voltageCanvas: document.getElementById('voltage-plot-canvas'),
        currentCanvas: document.getElementById('current-plot-canvas'),
        simulateBtn: document.getElementById('tl-simulate-button')
    };

    function plotTlResults(z, v, i) {
        if (tlVoltageChart) tlVoltageChart.destroy();
        if (tlCurrentChart) tlCurrentChart.destroy();
        const commonOpts = { responsive: true, maintainAspectRatio: false, scales: { x: { type: 'linear', title: { display: true, text: 'Posição na Linha (m) (z=0 é a fonte)' }, min: 0, max: z[z.length -1] }, y: { beginAtZero: true, title: { display: true } } }, plugins: { legend: { display: false } } };
        tlVoltageChart = new Chart(tlUI.voltageCanvas, { type: 'line', data: { labels: z, datasets: [{ data: v, borderColor: '#FF6384', tension: 0.1, pointRadius: 0 }] }, options: { ...commonOpts, plugins: { ...commonOpts.plugins, title: { display: true, text: 'Onda Estacionária de Tensão' } }, scales: { ...commonOpts.scales, y: { ...commonOpts.scales.y, title: { ...commonOpts.scales.y.title, text: 'Magnitude Normalizada (V)' } } } } });
        tlCurrentChart = new Chart(tlUI.currentCanvas, { type: 'line', data: { labels: z, datasets: [{ data: i, borderColor: '#36A2EB', tension: 0.1, pointRadius: 0 }] }, options: { ...commonOpts, plugins: { ...commonOpts.plugins, title: { display: true, text: 'Onda Estacionária de Corrente' } }, scales: { ...commonOpts.scales, y: { ...commonOpts.scales.y, title: { ...commonOpts.scales.y.title, text: 'Magnitude Normalizada (A)' } } } } });
    }

    // Função de cálculo para a linha de transmissão (CORRIGIDA)
    function runTlAnalysis() {
        const L = parseFloat(tlUI.lengthIn.value), Z0_val = parseFloat(tlUI.z0In.value), Vp_factor = parseFloat(tlUI.vpIn.value), freq_MHz = parseFloat(tlUI.freqIn.value), ZL_real = parseFloat(tlUI.zlRealIn.value), ZL_imag = parseFloat(tlUI.zlImagIn.value);
        if ([L, Z0_val, Vp_factor, freq_MHz, ZL_real, ZL_imag].some(isNaN)) { alert("Verifique se todos os valores são números válidos."); return; }
        
        // As propriedades dos números complexos agora são 're' e 'im' para consistência
        const Z0 = { re: Z0_val, im: 0 };
        const ZL = { re: ZL_real, im: ZL_imag };
        const freq_Hz = freq_MHz * 1e6;
        const Vp = Vp_factor * C0;

        const omega = 2 * Math.PI * freq_Hz, beta = omega / Vp;
        const gammaL = Complex.div(Complex.sub(ZL, Z0), Complex.add(ZL, Z0));
        const gammaL_mag = Complex.abs(gammaL);
        const vswr = (1 + gammaL_mag) / (1 - gammaL_mag);
        
        const tan_bl = Math.tan(beta * L);
        const jZ0tan = { re: 0, im: Z0.re * tan_bl };
        const jZLtan = { re: -ZL.im * tan_bl, im: ZL.re * tan_bl };
        
        const zin_num = Complex.add(ZL, jZ0tan);
        const zin_den = Complex.add(Z0, jZLtan);
        const zin = Complex.mul(Z0, Complex.div(zin_num, zin_den));
        
        tlUI.gammaOut.textContent = `${gammaL_mag.toFixed(3)} ∠ ${(Complex.angle(gammaL) * 180 / Math.PI).toFixed(2)}°`;
        tlUI.vswrOut.textContent = vswr.toFixed(3);
        tlUI.zinOut.textContent = Complex.toString(zin);

        const z_points = Array.from({ length: 401 }, (_, i) => (i / 400) * L);
        const V_plus = 1;
        const voltageMagnitude = [];
        const currentMagnitude = [];

        z_points.forEach(z => { 
            const z_prime = L - z; 
            const exp_pos = { re: Math.cos(beta * z_prime), im: Math.sin(beta * z_prime) };
            const exp_neg = { re: Math.cos(-beta * z_prime), im: Math.sin(-beta * z_prime) }; 
            const v_phasor = Complex.mul({re: V_plus, im: 0}, Complex.add(exp_pos, Complex.mul(gammaL, exp_neg)));
            const i_phasor = Complex.div(Complex.mul({re: V_plus, im: 0}, Complex.sub(exp_pos, Complex.mul(gammaL, exp_neg))), Z0);
            voltageMagnitude.push(Complex.abs(v_phasor));
            currentMagnitude.push(Complex.abs(i_phasor));
        });
        
        plotTlResults(z_points, voltageMagnitude, currentMagnitude);
    }
    
    function initTlineAnalysis() {
        tlUI.simulateBtn.addEventListener('click', runTlAnalysis);
        runTlAnalysis();
        tlineWorkspaceInitialized = true;
    }
    
    // ===================================================================
    // INICIALIZAÇÃO GERAL
    // ===================================================================
    switchTab('schematic'); // Começa na primeira aba
});
