// Der nachgebaute Roboter: Er steht statt Bluetooth im Browser und liest jeden Befehl wie der echte.
// Alles, was er braucht, steht in dieser einen Funktion, denn der Test schickt sie so in die Seite.
// test/zufall.js benutzt ihn ohne Browser, mit vorgespulter Zeit.
export function falscherRoboter(art) {
  // Welchen Teil der Strecke er geschafft hat. Die Motorplatine fährt an, fährt gleichmäßig und bremst.
  const anteil = ({ los, halt, dauer, an = 0 }) => {
    const t = Math.min(dauer, (halt ?? performance.now()) - los), ab = Math.max(0, t - (dauer - an));
    return t < an ? t * t / (2 * an * (dauer - an)) : (t - an / 2 - (ab && ab * ab / (2 * an))) / (dauer - an);
  };
  const R = window.R = { vorher: 0, unterwegs: [], tempi: [], schlange: [], weit: () => {
    // Wartet noch ein Tempo, kommt es dran, wenn das vorige zu Ende ist.
    while (R.schlange.length && performance.now() - R.rollt.los >= R.rollt.ms) {
      R.vorher += (0.34 * R.rollt.tempo * R.rollt.ms) / 1000;
      R.rollt = { ...R.schlange.shift(), los: R.rollt.los + R.rollt.ms };
    }
    return R.vorher + (R.rollt ? 0.34 * R.rollt.tempo * Math.min(R.rollt.ms, performance.now() - R.rollt.los) / 1000 : 0) + (R.fahrt ? R.fahrt.cm * anteil(R.fahrt) : 0);
  }, grad: () => R.gedreht + (R.rollt?.dreht ? R.rollt.dreht * Math.min(R.rollt.ms, performance.now() - R.rollt.los) * 6 * 64.5 / 115 / 1000 : 0) + (R.fahrt?.grad ? R.fahrt.grad * anteil(R.fahrt) : 0), gedreht: 0, drehungen: [],
  befehle: [], dateien: {}, neustarts: 0, verbindungen: 0, auswahl: 0, gestoppt: 0, groesstes: 0, fertig: 0 };
  let puffer = [], melde = null, verbunden = false, datei = null, warteschlange = Promise.resolve();
  const geraet = new EventTarget();
  const summe = (a) => a.reduce((x, y) => x + y, 0) & 255;
  const sag = (inhalt) => {
    if (!verbunden || art === 'stumm') return;
    const n = inhalt.length, r = [0xf3, (0xf3 + (n & 255) + (n >> 8)) & 255, n & 255, n >> 8, ...inhalt, summe(inhalt), 0xf4];
    for (let i = 0; i < r.length; i += 20) melde(r.slice(i, i + 20));
  };
  const trenne = () => { if (verbunden) { verbunden = false; geraet.dispatchEvent(new Event('gattserverdisconnected')); } };
  R.trenne = trenne;
  // Aus und wieder an. Der Browser wartet auf einen Roboter, der aus ist, ohne Ende.
  let wartet = null;
  R.schalteAus = () => { R.stromlos = true; R.rollt = R.fahrt = null; trenne(); };
  R.schalteAn = () => { R.stromlos = false; wartet?.ok(); wartet = null; };
  const neustart = () => {
    R.neustarts++;
    if (datei) { R.dateien.main = new TextDecoder().decode(Uint8Array.from(datei.daten)); datei = null; }
    for (const z of new TextEncoder().encode('PYB: fast reboot\r\n')) melde([z]);
    setTimeout(trenne, 30);
  };
  const haelt = () => { if (++R.gestoppt === 1) R.gestopptUm = performance.now(); };
  const rahmen = (b) => rahmenJetzt(b);
  const rahmenJetzt = (b) => {
    if (b[0] === 0x0d) { R.taub = false; sag(b); return; }
    if (b[0] === 0x28) {
      const code = new TextDecoder().decode(Uint8Array.from(b.slice(6)));
      // Die echte Firmware 44.01.011 macht aus True eine 1 und aus False eine 0, bevor sie antwortet.
      const antwort = (wert) => { const t = [...new TextEncoder().encode(`{"ret":${R.sagtTrue ? wert : { true: 1, false: 0 }[String(wert).toLowerCase()] ?? wert}}`)]; const sagt = () => R.verschluckt?.() || sag([0x28, b[1], b[2], b[3], t.length, 0, ...t]); R.spaet && strecke ? setTimeout(sagt, R.spaet) : sagt(); };
      const eilig = b[1] === 3;
      // Am echten Roboter dauerte eine Frage unterwegs 104 ms, davon gut 80 hier.
      // Mit R.runde kommt alle so viel ms eine Antwort, egal wie viel der Prüfrechner davon verbraucht.
      const spaeter = (wert, motor = 0) => {
        const jetzt = performance.now(), dauert = !eilig ? R.normal ?? 0 : R.runde ? Math.max(30, (R.zuletzt ?? -1e9) + R.runde - jetzt) : R.traege ?? 80;
        if (eilig) R.zuletzt = jetzt + dauert;
        setTimeout(() => antwort(wert), dauert + motor);
      };
      const macht = (befehl, ms) => { R.befehle.push(befehl); warteschlange = warteschlange.then(() => new Promise((ok) => setTimeout(() => { antwort('None'); ok(); }, ms))); };
      // Bei „patzt“ steigt er beim ersten Licht aus, bis man ihn wieder in den Live-Modus holt.
      if (R.taub) return;
      // Live darf nur etwas die Räder bewegen, das von selbst aufhört. Sonst fährt der echte Roboter
      // gegen die Wand, sobald ein Sensor in der Schleife etwas anderes sagt als hier nachgestellt.
      // Ein Tempo darf nur in genau dieser Form kommen, mit einem Ende nach höchstens 600 ms.
      const rolle = code.match(/^\(mbot2\.starter_shield\.neurons_request\("m_starter_shield","car_spd_mode_forward",\((-?\d+),(\d+),1,1\),1\),cyberpi\.ultrasonic2\.get\(1\)\)\[1\]$/);
      // Eine Strecke gleich an die Motoren nur mit einer Zeit, die zu ihr passt (1000 Grad/s², 6 Grad/s je Umdrehung).
      const strecke = code.match(/^mbot2\.starter_shield\.neurons_request\("m_starter_shield","car_pos_mode_(straight|wheel_clockwise)",\((-?\d+),(\d+),(\d+),1\),1\)$/);
      // Tempo und Farbe in einem: lang oder mit den zwei kurzen Namen
      const FARBE = /^(sum\(|max\(map\()\[cyberpi\.quad_rgb_sensor\.get_color_sta\(k,1\)/, LOS = 'setattr(mbot2,"los",lambda t:mbot2.starter_shield.neurons_request("m_starter_shield","car_spd_mode_forward",(t,600,1,1),1))';
      const nachFarbe = code.match(/^\(mbot2\.starter_shield\.neurons_request\("m_starter_shield","car_spd_mode_forward",\((\d+),600,1,1\),1\),((?:sum|max)\(.*\))\)\[1\]$/)
        ?? (R.unterName && code.match(/^\(mbot2\.los\((\d+)\),mbot2\.unten\(\)\)\[1\]$/));
      // Auf der Stelle drehen und dabei messen
      const dreht = code.match(/^\(mbot2\.starter_shield\.neurons_request\("m_starter_shield","car_spd_mode_turn_(left|right)",\((\d+),600,1,1\),1\),cyberpi\.ultrasonic2\.get\(1\)\)\[1\]$/);
      const achteAuf = (text) => {
        if (dreht && Number(dreht[2]) <= 20) return;
        if (text === LOS || nachFarbe && Number(nachFarbe[1]) <= 50 && (!nachFarbe[2] || FARBE.test(nachFarbe[2]))) return;
        if (rolle && Math.abs(rolle[1]) <= 50 && rolle[2] > 0 && rolle[2] <= 600) return;
        if (strecke && Number(strecke[3]) >= 300 && Number(strecke[3]) <= 1000 + Math.abs(strecke[2]) / 0.18) return;
        if (/neurons_request\(|_mode_|drive_|forward|backward|turn_|EM_(?!stop|get_)/.test(text)) R.ohneEnde = text;
      };
      achteAuf(code);
      // SOFORT geht an der Warteschlange vorbei, auch während er fährt. Etwas Normales hängt
      // dann fest, und mit ihm alles, was danach kommt (so steht es in der Firmware 44.01.011).
      if (R.riegel) { R.riegel = R.riegel.then(() => rahmenJetzt(b)); return; }
      // Auch das zweite, normale Stopp. Das erste kam schon als SOFORT.
      if (R.fahrt && !R.fahrt.direkt && !eilig) { if (!code.startsWith('mbot2.EM_stop')) R.gedraengelt = code; R.riegel = R.fahrt.ende.then(() => { R.riegel = null; rahmenJetzt(b); }); return; }
      if (eilig && R.fahrt) {
        if (art === 'taub') return; // eine Firmware, die unterwegs nichts sagt
        if (code === 'mbot2.EM_stop("ALL")') { R.fahrt.halt ??= performance.now(); haelt(); if (R.fahrt.direkt) { const f = R.fahrt, davor = f.cm * anteil({ ...f, halt: performance.now() - 20 }), v = (f.cm * anteil(f) - davor) * 50; f.fertig(); R.vorher += (R.nachlauf ?? 0) * (v / 27) ** 2; } antwort('None'); return; }
        if (code.startsWith('cyberpi.audio.play_tone(')) { R.unterwegs.push([code, Math.round(R.weit())]); setTimeout(() => antwort('None'), R.ton ?? 50); return; }
      }
      // Rollt er mit einem Tempo, bleibt er ansprechbar. Nach der Zeit steht er von selbst.
      const vorne = () => (typeof R.cm === 'function' ? R.cm() : R.cm) ?? 300;
      if (code === 'mbot2._get_use_cail_para()') { antwort(art === 'geeicht' ? 1 : 0); return; }
      // Messfahrt: Er zählt die Fragen mit.
      if (code === 'setattr(mbot2,"zz",0)') { R.zz = 0; antwort('None'); return; }
      if (code.startsWith('(setattr(mbot2,"zz",mbot2.zz+1),mbot2.zz')) { spaeter(++R.zz); return; }
      if (code.startsWith('hasattr(mbot2,"los")')) { antwort(R.unterName ? 'True' : 'False'); return; }
      if (code.startsWith('hasattr(')) { antwort(art === 'dumm' ? 'False' : 'True'); return; }
      if (art === 'taub' && R.rollt && performance.now() - R.rollt.los < R.rollt.ms) return;
      // Messfahrt: alles auf einmal. Räder in Grad, EM2 läuft andersherum. R.bewegung: x, y, z in m/s², im Stand zieht nur die Schwerkraft.
      if (code.startsWith('all([hasattr(')) { antwort(art === 'dumm' ? 'False' : 'True'); return; }
      if (code.startsWith('(lambda c,m:[c.ultrasonic2.get(1),')) {
        const rad = R.weit() * 17.76613, dreh = R.grad() * 115 / 64.5, a = R.bewegung?.() ?? [-0.1, 0.3, -9.6], v = R.rollt ? R.rollt.tempo : 0;
        const werte = [vorne(), rad + dreh, dreh - rad, ...(code.includes('get_yaw') ? [...a, -R.grad(), 0] : [v, v, -v, a[0], a[1]])];
        spaeter(JSON.stringify(werte), 60); return;
      }
      const steh = () => { if (R.fahrt?.direkt) R.fahrt.fertig(); R.vorher = R.weit(); R.gedreht = R.grad(); R.schlange = []; R.rollt = null; };
      if (code === LOS) { antwort('None'); return; }
      const name = code.match(/^setattr\(mbot2,"unten",lambda:(.*)\)$/);
      if (name && FARBE.test(name[1])) { if (art !== 'namenlos') R.unterName = name[1]; antwort('None'); return; }
      if (code === 'mbot2.unten()' && R.unterName) { antwort(R.unten?.(R.unterName) ?? 0); return; }
      if (nachFarbe) {
        steh();
        R.rollt = { tempo: Number(nachFarbe[1]), ms: 600, los: performance.now() };
        R.tempi.push(R.rollt.tempo);
        spaeter(R.unten?.(nachFarbe[2] ?? R.unterName) ?? 0, R.motor); return;
      }
      if (dreht) {
        steh();
        R.rollt = { tempo: 0, dreht: dreht[1] === 'left' ? -dreht[2] : Number(dreht[2]), ms: 600, los: performance.now() };
        R.drehungen.push(R.rollt.dreht);
        spaeter(vorne(), R.motor); return;
      }
      if (strecke) {
        // Die Platine fährt von selbst, der Roboter bleibt ansprechbar. Ein neuer Befehl bricht die alte Fahrt ab.
        if (art === 'lehntab') { R.taub = true; sag([0x28, b[1], b[2], b[3], 19, 0, ...new TextEncoder().encode('{"err":"TypeError"}')]); return; }
        if (R.fahrt) R.zuFrueh = code;
        steh();
        // Notiert wird, welche Fahrt das ist. Kurze sehen bei zwei Tempi gleich aus, dann gilt das übliche.
        const vor = strecke[1] === 'straight', weg = Math.round(strecke[2] / (vor ? 17.76613 : 115 / 64.5));
        const g = Math.abs(weg * (vor ? 17.76613 : 115 / 64.5)), zehntel = (s) => Math.round(s * 10) * 100;
        const passt = (v, an = Math.max(100, zehntel(Math.min(Math.sqrt(g / 1000), v / 1000)))) => an === Number(strecke[4]) && Math.max(2 * an + 100, zehntel(g <= v * v / 1000 ? 2 * Math.sqrt(g / 1000) : g / v + v / 1000)) === Number(strecke[3]);
        const tempo = (vor ? [50, 30, 80] : [30, 50, 80]).find((t) => passt(t * 6));
        R.befehle.push(`mbot2.${vor ? 'straight' : 'turn'}(${weg},${tempo})`);
        R.direkt = (R.direkt ?? 0) + 1;
        const dauer = Number(strecke[3]), diese = { cm: vor ? strecke[2] / 17.76613 : 0, grad: vor ? 0 : strecke[2] * 64.5 / 115, dauer, an: Number(strecke[4]), los: performance.now(), direkt: true };
        diese.fertig = () => { if (R.fahrt !== diese) return; clearTimeout(diese.uhr); [R.vorher, R.gedreht] = [R.weit(), R.grad()]; R.fahrt = null; R.fertig++; };
        diese.uhr = setTimeout(diese.fertig, dauer);
        R.fahrt = diese;
        if (art === 'reisst') { setTimeout(trenne, 200); return; }
        antwort('None'); return;
      }
      if (rolle) {
        const neu = { tempo: Number(rolle[1]), ms: Number(rolle[2]), los: performance.now() };
        R.tempi.push(neu.tempo);
        // „sammelt“: Die Motoren fahren jedes Tempo zu Ende, statt das neue gleich zu übernehmen.
        if (art === 'sammelt' && R.rollt && (R.weit(), performance.now() - R.rollt.los < R.rollt.ms)) R.schlange.push(neu);
        else { steh(); R.rollt = neu; }
        spaeter(vorne(), R.motor); return;
      }
      if (code === '(mbot2.EM_stop("ALL"),cyberpi.ultrasonic2.get(1))[1]') { steh(); R.tempi.push(0); spaeter(vorne()); return; }
      if (code.startsWith('mbot2.EM_stop')) steh();
      // Wie der echte: Zu lange Befehle verschwinden ohne Antwort.
      if (b.length - 6 > 255) { R.zuLang = code; return; }
      // Er lernt eine Funktion in Stücken. „dumm“ kann sie nicht zusammensetzen, „altklug“
      // nur als Ausdruck, „stur“ kennt schon den Platz dafür nicht.
      const app = '__import__("sys").modules["app"]';
      if (code.startsWith('__import__("sys").modules.setdefault("app",{})')) { if (art !== 'stur') { R.neu = {}; antwort('None'); } return; }
      if (code.startsWith(`${app}["neu"].update({`)) {
        const [, i, text] = code.match(/update\(\{(\d+):(".*")\}\)$/);
        R.neu[i] = JSON.parse(text); antwort('None'); return;
      }
      if (code.startsWith('exec(')) {
        if (art === 'altklug' && b[1] === 4) return;
        if (Object.keys(R.neu).length !== Number(code.match(/range\((\d+)\)/)[1])) { sag([0x28, b[1], b[2], b[3], 18, 0, ...new TextEncoder().encode('{"err":"KeyError"}')]); return; }
        achteAuf(Object.values(R.neu).join(''));
        if (art !== 'dumm') R.kann = [...(R.kann ?? []), Object.values(R.neu).join('').match(/^def (\w+)\([^]*\n return /)[1]];
        R.beigebracht = (R.beigebracht ?? 0) + 1; antwort('None'); return;
      }
      const kann = code.match(/^"(\w+)" in /);
      if (kann) { antwort(R.kann?.includes(kann[1]) ? 'True' : 'False'); return; }
      if (code === `${app}.get("fehler")`) { antwort('"RuntimeError(\'maximum recursion depth exceeded\',)"'); return; }
      // Was sieht er? R.vorUndUnter(was, abstand) antwortet true, false oder null (ein Sensor fehlt).
      const sieht = code.match(/^__import__\("sys"\)\.modules\["app"\]\["sieht"\]\("(\w+)",(\d+),cyberpi\)$/);
      if (sieht && R.kann?.includes('sieht')) {
        R.gefragt = [...(R.gefragt ?? []), `sieht("${sieht[1]}",${sieht[2]})`];
        const da = R.vorUndUnter?.(sieht[1], Number(sieht[2])) ?? null;
        setTimeout(() => antwort({ true: 'True', false: 'False' }[da] ?? 'None'), 60);
        return;
      }
      if (FARBE.test(code)) { antwort(R.unten?.(code) ?? 0); return; }
      if (code === 'cyberpi.audio.stop()' || code === 'cyberpi.led.on(0,0,0)' && b[1] === 0) { R.aus = [...(R.aus ?? []), code]; return; }
      if (code.startsWith('cyberpi.led.on(')) {
        if (art === 'patzt' && !R.gepatzt) { R.gepatzt = R.taub = true; return; }
        macht(code, 20); return;
      }
      if (code.startsWith('cyberpi.audio.play_until(')) { macht(code, 400); return; }
      if (code.startsWith('cyberpi.audio.play_tone(')) { macht(code, 50); return; }
      if (code.startsWith('cyberpi.ultrasonic2.play(')) { macht(code, 400); return; }
      if (code === 'cyberpi.ultrasonic2.get(1)') { spaeter(vorne()); return; }
      if (code.includes('is_press')) { antwort(Boolean(R.joystick)); return; }
      if (code === 'cyberpi.get_loudness("maximum")') { R.gemessen = (R.gemessen ?? 0) + 1; antwort(R.laut ?? 3); return; }
      const horcht = R.kann?.includes('horche') && code.match(/\["app"\]\["horche"\]\((\d), (\d+), (None|\d+)\)$/);
      if (horcht) {
        R.horcht = (R.horcht ?? 0) + 1;
        // R.plan: wie oft es klatscht, sobald er das nächste Mal neu zu horchen anfängt
        if (horcht[3] === 'None' && R.plan?.length) R.klatscher = R.plan.shift();
        let zeit = 0; // hört wie der echte nur so lange zu und meldet sich sofort, wenn es reicht
        const hin = () => {
          const da = R.klatscher ?? 0;
          if (da >= (Number(horcht[1]) || 1)) { R.klatscher = 0; antwort(`[${da}, 90, 3]`); } else if ((zeit += 50) >= horcht[2]) antwort(`[0, ${R.laut ?? 6}, 3]`); else setTimeout(hin, 50);
        };
        hin();
        return;
      }
      if (code.includes('machine.reset')) { neustart(); return; }
      if (code.startsWith('mbot2.EM_stop')) { haelt(); return; }
      const fahrt = code.match(/^mbot2\.(straight|turn)\((-?\d+),(\d+)\)$/);
      if (fahrt) {
        R.befehle.push(code);
        if (art === 'reisst') { setTimeout(trenne, 200); return; }
        // Der echte schläft so lange, wie die Fahrt dauert, auch wenn ihn jemand früher anhält.
        warteschlange = warteschlange.then(() => new Promise((ok) => {
          const vor = fahrt[1] === 'straight', cm = vor ? Number(fahrt[2]) : 0, dauer = R.dauert?.(vor, fahrt[2], fahrt[3]) ?? R.dauer ?? 250;
          const diese = R.fahrt = { cm, grad: vor ? 0 : Number(fahrt[2]), dauer, los: performance.now() };
          diese.ende = new Promise((da) => setTimeout(() => { [R.vorher, R.gedreht] = [R.weit(), R.grad()]; R.fahrt = null; R.fertig++; antwort('None'); ok(); da(); }, dauer));
        }));
        return;
      }
      // Was er nicht kennt, darf kein Test für erledigt halten.
      if (!/firmware|battery|config/.test(code)) { R.unbekannt = code; return; }
      antwort(code.includes('firmware') ? '"44.01.013"' : code.includes('battery') ? (art === 'schwach' ? 12 : 87) : 'None');
      if (code.includes('write_config') && datei?.voll && art !== 'traege') setTimeout(neustart, 100);
      return;
    }
    if (b[0] === 1 && b[2] === 0x5e) {
      const d = b.slice(6), u32 = (i) => (d[i] | d[i + 1] << 8 | d[i + 2] << 16 | d[i + 3] << 24) >>> 0;
      if (b[3] === 1) datei = { laenge: u32(1), pruef: u32(5), pfad: String.fromCharCode(...d.slice(9)), daten: [] };
      else {
        if (u32(0) !== datei.daten.length || d.length - 4 > 80) { R.falsch = 'Block'; return; }
        datei.daten.push(...d.slice(4));
        if (datei.daten.length === datei.laenge) {
          let x = 0; for (let i = 0; i < datei.laenge; i += 4) x ^= datei.daten[i] | datei.daten[i + 1] << 8 | datei.daten[i + 2] << 16 | datei.daten[i + 3] << 24;
          if ((x >>> 0) !== datei.pruef || datei.laenge % 80 !== 4 || datei.pfad !== '/flash/_xx_main.py') { R.falsch = 'Datei'; return; }
          datei.voll = true;
        }
      }
      sag([1, 0, 0x5e, b[3], 1, 0, 0]);
    }
  };
  const schreibe = async (v) => {
    if (!verbunden) throw new Error('GATT weg');
    R.groesstes = Math.max(R.groesstes, v.length);
    if (R.paketWeg?.()) return;
    puffer.push(...v);
    // Fehlt ein Paket, passt nichts mehr zusammen. Wie der echte dann wieder hineinfindet, ist noch nicht gemessen.
    // R.halb: Er „sucht“ den nächsten Anfang oder „wirft“ alles weg, was bis dahin kam. Ohne R.halb darf es nicht passieren.
    while (puffer.length >= 4) {
      const n = puffer[2] | puffer[3] << 8;
      if (R.halb && (puffer[0] !== 0xf3 || puffer[1] !== ((0xf3 + puffer[2] + puffer[3]) & 255))) { puffer.shift(); continue; }
      if (puffer.length < n + 6) return;
      const r = puffer.splice(0, n + 6), inhalt = r.slice(4, 4 + n);
      if (r[0] !== 0xf3 || r[4 + n] !== summe(inhalt)) {
        if (!R.halb) { R.falsch = 'Rahmen'; return; }
        puffer = R.halb === 'sucht' ? [...r.slice(1), ...puffer] : [];
        continue;
      }
      setTimeout(() => rahmen(inhalt), 5);
    }
  };
  const lesen = Object.assign(new EventTarget(), { startNotifications: async () => {} });
  melde = (bytes) => { const e = new Event('characteristicvaluechanged'); lesen.value = new DataView(Uint8Array.from(bytes).buffer); lesen.dispatchEvent(e); };
  const kanaele = { ffe2: lesen, ffe3: { writeValueWithoutResponse: schreibe, writeValue: schreibe } };
  geraet.name = 'Makeblock_LE_test';
  geraet.gatt = {
    async connect() {
      if (art === 'weg') throw new Error('nicht da');
      if (R.stromlos) await new Promise((ok, nein) => { wartet = { ok, nein }; });
      if (verbunden) throw new Error('schon verbunden');
      verbunden = true; puffer = []; R.verbindungen++;
      return { getPrimaryService: async () => ({ getCharacteristic: async (id) => kanaele[id.slice(4, 8)] }) };
    },
    disconnect() { wartet?.nein(new Error('abgebrochen')); wartet = null; trenne(); },
  };
  if (art === 'keins') { Object.defineProperty(navigator, 'bluetooth', { value: undefined, configurable: true }); return; }
  Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: { requestDevice: async () => {
    R.auswahl++;
    if (art === 'abbruch') throw new Error('User cancelled');
    return geraet;
  } } });
}
