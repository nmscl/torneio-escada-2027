/* Contas da edição 2027: Firebase Authentication + regras do Firestore (firestore.rules). */
(function () {
  'use strict';
  var app, auth, pronto, aSair = Promise.resolve(); /* quem entra espera que a saída anterior acabe */
  var col = function () { return app.firestore().collection('alunos'); };
  var raiz = function (n) { return app.firestore().collection(n); };
  var hex = async function (t) { var b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return Array.from(new Uint8Array(b), function (x) { return x.toString(16).padStart(2, '0'); }).join(''); };
  var projecao = function (dono, prova) { return '__torneio__' + encodeURIComponent(dono) + '__' + encodeURIComponent(prova); };
  var chaveAcesso = function (prova, cc) { return hex('acesso|' + prova + '|' + String(cc).trim()); };
  var senhaPin = function (email, pin) { return hex('pin|' + email + '|' + String(pin).padStart(6, '0')); }; /* 1234 e 001234 são o mesmo PIN */
  var LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  var MSG = {
    'auth/invalid-email': 'Escreve um email válido.', 'auth/email-already-in-use': 'Este utilizador já existe.', 'auth/weak-password': 'A password precisa de 8 caracteres ou mais.',
    'auth/user-disabled': 'Esta conta está desativada.', 'auth/network-request-failed': 'Sem ligação à Internet. Tenta novamente.', 'auth/requires-recent-login': 'Volta a entrar e tenta novamente.',
    'auth/operation-not-allowed': 'O início de sessão por email ainda não está ativo no projeto Firebase (Authentication, Sign-in method, Email/Password).', 'auth/configuration-not-found': 'O Authentication ainda não está ativo no projeto Firebase.'
  };
  function erro(e, credenciais) {
    var c = e && e.code || '';
    if (/^auth\/(invalid-credential|invalid-login-credentials|wrong-password|user-not-found|missing-password)$/.test(c)) return new Error(credenciais);
    if (c === 'auth/too-many-requests') return new Error('Demasiadas tentativas seguidas. Espera alguns minutos e tenta novamente.');
    return MSG[c] ? new Error(MSG[c]) : e;
  }
  /* Cada página usa a sua sessão: um aluno e um professor podem entrar no mesmo browser. */
  function iniciar(cfg, nome) {
    app = firebase.initializeApp(cfg, nome); auth = app.auth(); auth.languageCode = 'pt'; /*EMULADOR*/
    pronto = auth.setPersistence(firebase.auth.Auth.Persistence.SESSION).catch(function () {}).then(function () { return new Promise(function (ok) { var fim = auth.onAuthStateChanged(function (u) { fim(); ok(u); }, function () { ok(null); }); }); });
    return app;
  }
  /* Conta criada numa ligação à parte, para não trocar a sessão de quem está a trabalhar. */
  async function criarOutra(email, senha) {
    var outra = firebase.initializeApp(app.options, 'criar-' + crypto.randomUUID()), a = outra.auth(); var auth = a; /*EMULADOR*/
    try { await a.setPersistence(firebase.auth.Auth.Persistence.NONE); var c = await a.createUserWithEmailAndPassword(email, senha); return c.user.uid; }
    catch (e) { throw e.code === 'auth/too-many-requests' ? new Error('O Firebase limita as contas novas por hora em cada rede. Espera e tenta novamente mais tarde.') : erro(e, 'Não foi possível criar a conta.'); }
    finally { outra.delete().catch(function () {}); }
  }

  /* ---------- Alunos ---------- */
  var feitas = new Map();
  function contaAluno(prova, cc, pin) {
    var k = prova + '|' + cc + '|' + pin;
    if (!feitas.has(k)) { var email = 'a' + Array.from(crypto.getRandomValues(new Uint8Array(12)), function (b) { return b.toString(16).padStart(2, '0'); }).join('') + '@alunos.torneio-escada.invalid'; feitas.set(k, senhaPin(email, pin).then(function (s) { return criarOutra(email, s); }).then(function (uid) { return { uid: uid, email: email }; })); feitas.get(k).catch(function () { feitas.delete(k); }); }
    return feitas.get(k);
  }
  /* Chamado dentro de fbMutate, depois de todas as leituras: acompanha logins, PIN, remoções e desclassificações. */
  async function gravarAcessos(tx, dono, prova, antes, depois, alunos) {
    var membros = col().doc(projecao(dono, prova)).collection('membros'), vivos = new Map(alunos.map(function (p) { return [p.id, p]; })), apagar = new Map(), por = new Map();
    for (var [id, p] of vivos) {
      var a = antes.get(id) || {}, d = depois.get(id) || {};
      if (d.cc === undefined) continue;
      var mudou = a.cc !== d.cc || a.pin !== d.pin || !d.uid, uid = d.uid;
      if (mudou) {
        var c = await contaAluno(prova, d.cc, d.pin); uid = d.uid = c.uid; depois.set(id, d);
        if (a.uid && a.uid !== uid) apagar.set('m' + a.uid, membros.doc(a.uid));
        if (a.cc !== undefined && a.cc !== d.cc) { var velha = await chaveAcesso(prova, a.cc); apagar.set(velha, raiz('acessos').doc(velha)); }
        var nova = await chaveAcesso(prova, d.cc); por.set(nova, [raiz('acessos').doc(nova), { ownerId: dono, provaId: prova, email: c.email }]);
      }
      var fora = p.status === 'disqualified', eraFora = a.status === 'disqualified';
      if (fora && uid) apagar.set('m' + uid, membros.doc(uid));
      else if (uid && (mudou || eraFora)) por.set('m' + uid, [membros.doc(uid), { playerId: id }]);
    }
    for (var [rid, r] of antes) if (!vivos.has(rid)) {
      if (r.uid) apagar.set('m' + r.uid, membros.doc(r.uid));
      if (r.entrada && r.entrada.s) apagar.set('e' + rid, raiz('acessos').doc(r.entrada.s));
      if (r.cc !== undefined) { var k = await chaveAcesso(prova, r.cc); apagar.set(k, raiz('acessos').doc(k)); }
      apagar.set('f' + rid, col().doc(projecao(dono, prova)).collection('fotos').doc(rid));
    }
    apagar.forEach(function (ref, k) { if (!por.has(k)) tx.delete(ref); });
    por.forEach(function (x) { tx.set(x[0], x[1]); });
  }
  /* ---------- Entrada só com login e PIN ----------
     O mesmo login pode existir em provas de clientes diferentes. Cada aluno ocupa um lugar «login + número» em acessos, que só se
     lê conhecendo o login e não diz de que prova é. O PIN confirma qual dos alunos é. O aluno guarda em «entrada» o lugar que tem. */
  var LUGARES = 10, lugar = function (cc, n) { return hex('entrada|' + String(cc).trim() + '|' + n); }, aIndexar = new Map();
  var porIndexar = function (r) { return r.cc !== undefined && r.uid && r.status !== 'disqualified' && !(r.entrada && r.entrada.cc === String(r.cc) && r.entrada.uid === r.uid); };
  async function indexar(dono, prova, linhas) {
    var k = dono + '|' + prova, fila = []; linhas.forEach(function (r, id) { if (porIndexar(r)) fila.push(id); }); if (!fila.length) return;
    /* Uma de cada vez por prova. Quem chega a meio espera e trata dos seus: podem ser alunos que a outra ainda não viu. */
    while (aIndexar.has(k)) await aIndexar.get(k);
    var livre; aIndexar.set(k, new Promise(function (r) { livre = r; }));
    try {
      var grupo = await hex('grupo|' + prova), ac = raiz('acessos');
      /* Vários por operação, para os ecrãs abertos não voltarem a ler a prova por cada aluno. */
      for (var i = 0; i < fila.length; i += 25) { var parte = fila.slice(i, i + 25); await app.firestore().runTransaction(async function (tx) {
        var ocupados = new Set(), feitos = await Promise.all(parte.map(function (id) { return tx.get(col().doc(id)); })), por = [];
        for (var d of feitos) {
          if (!d.exists || !porIndexar(d.data())) continue;
          var r = d.data(), e = await tx.get(ac.doc(await chaveAcesso(prova, r.cc))); if (!e.exists) continue;
          for (var n = 0; ; n++) { var h = await lugar(r.cc, n); if (ocupados.has(h)) continue; var s = await tx.get(ac.doc(h)); if (!s.exists || s.data().ownerId === dono && s.data().grupo === grupo) { ocupados.add(h); break; } }
          por.push([d, r, h, e.data().email]);
        }
        por.forEach(function (x) { var velho = x[1].entrada && x[1].entrada.s; if (velho && !ocupados.has(velho)) tx.delete(ac.doc(velho)); });
        por.forEach(function (x) { tx.set(ac.doc(x[2]), { ownerId: dono, grupo: grupo, email: x[3], em: Date.now() }); tx.update(x[0].ref, { entrada: { s: x[2], cc: String(x[1].cc), uid: x[1].uid } }); });
      }); }
    } finally { aIndexar.delete(k); livre(); }
  }
  async function indexarConta(dono) {
    var por = new Map(); (await col().where('ownerId', '==', dono).get()).docs.forEach(function (d) { var r = d.data(); if (r.tipo && r.tipo !== 'aluno' || !r.provaId) return; if (!por.has(r.provaId)) por.set(r.provaId, new Map()); por.get(r.provaId).set(d.id, r); });
    for (var [p, l] of por) await indexar(dono, p, l);
  }
  /* Vai direto à prova do aluno. Só pergunta se o mesmo login e PIN servirem em mais do que uma. */
  async function entrarDireto(cc, pin, escolher) {
    var mau = 'Utilizador ou PIN incorreto.', lista = [], certos = [];
    for (var b = 0; ; b += LUGARES) {
      var ids = await Promise.all(Array.from({ length: LUGARES }, function (_, i) { return lugar(cc, b + i); })), l = (await Promise.all(ids.map(function (h) { return raiz('acessos').doc(h).get({ source: 'server' }); }))).filter(function (s) { return s.exists; });
      if (!l.length) break; lista = lista.concat(l.map(function (s) { return s.data(); }));
    }
    lista.sort(function (x, y) { return y.em - x.em; }); await pronto; await aSair;
    var tentar = async function (email) {
      var c; try { c = await auth.signInWithEmailAndPassword(email, await senhaPin(email, pin)); } catch (e) { var x = erro(e, mau); if (x.message === mau) return null; throw x; }
      var d = (await col().where('uid', '==', c.user.uid).get({ source: 'server' })).docs.find(function (x) { return x.data().status !== 'disqualified'; }); return d ? { id: d.id, row: d.data(), email: email } : null;
    };
    try {
      for (var x of lista) { var r = await tentar(x.email); if (r) certos.push(r); }
      if (!certos.length) throw new Error(mau);
      var qual = certos[0];
      if (certos.length > 1) {
        var nomes = await Promise.all(certos.map(function (c) { return col().doc(projecao(c.row.ownerId, c.row.provaId)).get().then(function (s) { return s.exists && s.data().settings && s.data().settings.title || 'Torneio Escada'; }); }));
        var i = await escolher(certos.map(function (c, k) { return { prova: nomes[k], aluno: c.row.nome }; })); if (i == null) throw new Error('Escolhe a prova para entrar.'); qual = certos[i];
      }
      if (auth.currentUser == null || auth.currentUser.uid !== qual.row.uid) qual = await tentar(qual.email); if (!qual) throw new Error(mau); return qual;
    } catch (e) { await auth.signOut().catch(function () {}); throw e; }
  }

  /* Alunos trazidos da plataforma original: ficam com o login e o PIN à espera, e a conta de cada um cria-se aqui.
     O Firebase limita as contas novas por hora; o que faltar continua à espera e pode ser retomado em Alunos. */
  function semAcesso(dono, prova) { return col().where('ownerId', '==', dono).where('provaId', '==', prova).where('semAcesso', '==', true).get(); }
  async function criarAcessos(dono, prova, aviso) {
    var todos = (await col().where('ownerId', '==', dono).where('provaId', '==', prova).get({ source: 'server' })).docs.filter(function (d) { return !d.data().tipo || d.data().tipo === 'aluno'; });
    var usados = new Set(todos.map(function (d) { return d.data().cc; }).filter(Boolean)), fila = todos.filter(function (d) { return d.data().semAcesso === true; }), total = fila.length, feitos = 0, erros = null, nada = firebase.firestore.FieldValue.delete();
    async function um(d) {
      var r = d.data(), p = r.acessoPendente || {}, l = app.firestore().batch();
      if (r.cc !== undefined || !p.cc || usados.has(p.cc)) { l.update(d.ref, { semAcesso: nada, acessoPendente: nada }); return l.commit(); } /* entretanto o professor deu-lhe outro acesso */
      usados.add(p.cc); var c = await contaAluno(prova, p.cc, p.pin);
      l.set(raiz('acessos').doc(await chaveAcesso(prova, p.cc)), { ownerId: dono, provaId: prova, email: c.email });
      if (r.status !== 'disqualified') l.set(col().doc(projecao(dono, prova)).collection('membros').doc(c.uid), { playerId: d.id });
      l.update(d.ref, { cc: p.cc, pin: p.pin, authVersion: 1, uid: c.uid, semAcesso: nada, acessoPendente: nada }); await l.commit();
    }
    async function linha() { while (fila.length && !erros) { var d = fila.shift(); try { await um(d); feitos++; if (aviso) aviso(feitos, total); } catch (e) { erros = e; } } }
    await Promise.all([linha(), linha(), linha(), linha()]);
    await indexar(dono, prova, new Map((await col().where('ownerId', '==', dono).where('provaId', '==', prova).get({ source: 'server' })).docs.filter(function (d) { return !d.data().tipo || d.data().tipo === 'aluno'; }).map(function (d) { return [d.id, d.data()]; })));
    return { feitos: feitos, faltam: total - feitos, erro: erros };
  }
  /* Os desafios dos alunos ficam na projeção; a gestão lê daí a escada e as penalizações mais recentes. */
  function aplicarProjecao(state, proj) {
    if (!proj || !proj.ladders) return;
    var oficiais = new Map(state.players.filter(function (p) { return p.status === 'official'; }).map(function (p) { return [p.id, p]; })), vistos = new Set();
    var nova = {}; ['M', 'F'].forEach(function (g) { nova[g] = (proj.ladders[g] || []).filter(function (id) { var p = oficiais.get(id); if (!p || vistos.has(id) || ladderOf(state, p) !== g) return false; vistos.add(id); return true; }); });
    ['M', 'F'].forEach(function (g) { state.ladders[g].forEach(function (id) { if (!vistos.has(id)) nova[g].push(id); }); }); state.ladders = nova;
    /* A validação de inscrições conta com os alunos na ordem da escada. */
    var lugar = new Map(nova.M.concat(nova.F).map(function (id, i) { return [id, i]; })), l = function (p) { return lugar.has(p.id) ? lugar.get(p.id) : 1e6; }; state.players.sort(function (x, y) { return l(x) - l(y); });
    var publicos = new Map((proj.players || []).map(function (p) { return [p.id, p]; }));
    state.players.forEach(function (p) { var q = publicos.get(p.id); if (!q) return; p.suspendedUntil = q.suspendedUntil || null; p.suspendedIndefinitely = q.suspendedIndefinitely === true; p.challengeBanUntil = q.challengeBanUntil || null; if (q.lastPenalty !== undefined) p.lastPenalty = q.lastPenalty || null; p.availabilityPreferences = q.availabilityPreferences == null ? null : q.availabilityPreferences; });
  }
  async function resolverCodigo(texto) {
    var c = String(texto || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!/^[A-HJ-KM-NP-Z2-9]{8}$/.test(c)) throw new Error('O código da prova tem 8 letras e números. Confirma-o com o teu professor.');
    var s = await raiz('codigos').doc(c).get({ source: 'server' }); if (!s.exists) throw new Error('Este código de prova não existe. Confirma-o com o teu professor.');
    var d = s.data(); return { dono: d.ownerId, prova: d.provaId };
  }
  async function entrarAluno(prova, cc, pin) {
    var mau = 'Utilizador ou PIN incorreto.', s = await raiz('acessos').doc(await chaveAcesso(prova, cc)).get({ source: 'server' }); if (!s.exists) throw new Error(mau);
    var email = s.data().email, c; await pronto; await aSair;
    try { c = await auth.signInWithEmailAndPassword(email, await senhaPin(email, String(pin))); } catch (e) { throw erro(e, mau); }
    var r = await col().where('uid', '==', c.user.uid).get({ source: 'server' }), d = r.docs.find(function (x) { return x.data().provaId === prova && x.data().status !== 'disqualified'; });
    if (!d) { await auth.signOut(); throw new Error('O teu acesso já não está disponível. Fala com o teu professor.'); }
    return { id: d.id, row: d.data() };
  }
  /* Um aluno só pode mexer nestes campos da prova (ver firestore.rules). */
  function parteAluno(p) { return { ladders: p.ladders, matches: p.matches, players: p.players, challengeCooldowns: p.challengeCooldowns, version: p.version, updatedAt: p.updatedAt }; }

  /* ---------- Professores ---------- */
  /* O Firebase identifica contas por email. Quem escolhe só um nome de utilizador fica com um endereço interno, que nunca recebe correio. */
  var INTERNO = '@contas.torneio-escada.invalid';
  function normalEmail(v) {
    var t = String(v || '').trim().toLowerCase(); if (t.indexOf('@') >= 0) return t;
    if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(t)) throw new Error('O utilizador tem 3 a 30 letras sem acentos, números, ponto, hífen ou traço baixo. Também podes usar o teu email.');
    return t + INTERNO;
  }
  function nomeConta(v) { v = String(v || ''); return v.slice(-INTERNO.length) === INTERNO ? v.slice(0, -INTERNO.length) : v; }
  async function fichaConta(uid) { var s = await raiz('administradores').doc(uid).get({ source: 'server' }); return s.exists ? s.data() : null; }
  async function criarFicha(user, nome) {
    var ref = raiz('administradores').doc(user.uid);
    await app.firestore().runTransaction(async function (tx) {
      var f = await tx.get(ref); if (f.exists) return; var email = normalEmail(user.email);
      tx.set(ref, { username: email, usernameKey: email, name: String(nome || email).trim().slice(0, 120), role: 'general', enabled: true, authVersion: 1, provas: {}, criadaEm: new Date().toISOString() });
    });
  }
  async function registar(nome, email, senha) {
    if (String(senha).length < 8) throw new Error(MSG['auth/weak-password']); await pronto; await aSair; var c;
    try { c = await auth.createUserWithEmailAndPassword(normalEmail(email), senha); }
    catch (e) {
      if (e.code !== 'auth/email-already-in-use') throw erro(e, 'Não foi possível criar a conta.');
      /* Conta começada e interrompida a meio: conclui-se com a mesma password. */
      try { c = await auth.signInWithEmailAndPassword(normalEmail(email), senha); } catch (x) { throw new Error('Este utilizador já existe. Escolhe outro ou entra com a tua password.'); }
      if (await fichaConta(c.user.uid)) { await auth.signOut(); throw new Error('Este utilizador já existe. Entra com a tua password.'); }
    }
    await criarFicha(c.user, nome); return c.user;
  }
  async function entrar(email, senha) {
    await pronto; await aSair; var c, mau = 'Utilizador ou password incorretos.';
    try { c = await auth.signInWithEmailAndPassword(normalEmail(email), senha); } catch (e) { throw erro(e, mau); }
    var f = await fichaConta(c.user.uid);
    if (!f || f.deleted || f.deleting || f.enabled === false) { await auth.signOut(); throw new Error(f ? 'Esta conta está desativada ou foi eliminada.' : 'Esta conta ainda não está completa. Usa «Criar conta» com o mesmo utilizador e password.'); }
    porGuardar = { uid: c.user.uid, senha: senha }; return { uid: c.user.uid, row: f };
  }
  async function novaPassword(email) { if (nomeConta(normalEmail(email)).indexOf('@') < 0) throw new Error('Esta conta não tem email, por isso a password não se pode recuperar.'); await pronto; await aSair; try { await auth.sendPasswordResetEmail(normalEmail(email)); } catch (e) { if (!/user-not-found/.test(e.code)) throw erro(e, 'Não foi possível enviar o email.'); } }
  async function mudarPassword(atual, nova) {
    if (String(nova).length < 8) throw new Error(MSG['auth/weak-password']); var u = auth.currentUser; if (!u) throw new Error('Volta a entrar.');
    try { await u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email, atual)); } catch (e) { throw erro(e, 'A password atual está incorreta.'); }
    try { await u.updatePassword(nova); } catch (e) { throw erro(e, 'Não foi possível mudar a password.'); }
    /* As sessões abertas antes desta deixam de valer (firestore.rules, «desde»). */
    try { await raiz('administradores').doc(u.uid).update({ desde: await horaEntrada(true) }); } catch (e) { throw new Error('A password mudou, mas não foi possível fechar as outras sessões. Confirma a internet e muda-a outra vez.'); }
    porGuardar = { uid: u.uid, senha: nova }; await guardarPassword();
  }
  async function horaEntrada(nova) { var t = await auth.currentUser.getIdTokenResult(!!nova); return Number(t.claims.auth_time); }

  /* ---------- GOD Mode, com o utilizador e a password do gerador de chaves ----------
     A password nunca sai daqui: segue só um resumo, e o que volta é a chave do gerador, fechada com a mesma password.
     Com ela faz-se uma cadeia: a raiz é uma assinatura e cada elo é o SHA-256 do anterior. godAtual/esc guarda o último elo
     usado; para entrar mostra-se o elo antes desse, que as regras conferem. Vale 2 horas pelo relógio da base de dados. */
  var CONTAS = 'https://contas.nunomscl.workers.dev', ELOS = 10000, HORAS2 = 72e5;
  var hexa = function (b) { return Array.from(new Uint8Array(b), function (x) { return x.toString(16).padStart(2, '0'); }).join(''); };
  var b64 = function (s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); };
  async function chaveGerador(util, pw) {
    var S = crypto.subtle, e = new TextEncoder(), mau = 'Utilizador ou password incorretos, ou demasiadas tentativas.', r, j, f; util = util.trim().toLowerCase();
    var k = await S.importKey('raw', e.encode(pw.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
    var ph = hexa(await S.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode('NL-CONTA|GOD|' + util), iterations: 600000 }, k, 256));
    try { r = await fetch(CONTAS + '/god/entrar', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ util: util, ph: ph }) }); } catch (x) { throw new Error(MSG['auth/network-request-failed']); }
    j = await r.json().catch(function () { return {}; }); if (r.status >= 500) throw new Error('O servidor não respondeu. Tenta outra vez daqui a pouco.');
    if (!r.ok || j.erro || !j.cofre) throw new Error(mau); f = j.cofre;
    try {
      k = await S.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: b64(f.sal), iterations: 600000 }, await S.importKey('raw', e.encode(pw.normalize('NFKC').trim()), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      f = JSON.parse(new TextDecoder().decode(await S.decrypt({ name: 'AES-GCM', iv: b64(f.iv) }, k, b64(f.c))));
    } catch (x) { throw new Error(mau); }
    try { return await S.importKey('pkcs8', b64(f.ed), 'Ed25519', false, ['sign']); } catch (x) { throw new Error('Este navegador não permite esta entrada. Atualiza-o ou usa outro.'); }
  }
  /* ---------- Passwords das contas, legíveis só no GOD Mode ----------
     Cada equipamento cifra a password com uma chave pública (RSA). A chave que as abre é criada na primeira entrada GOD e fica
     na base de dados fechada com uma assinatura do gerador. Nada disto segue nem fica em texto simples. */
  var porGuardar = null, abrir = null, RSA = { name: 'RSA-OAEP', hash: 'SHA-256' };
  var paraB64 = function (b) { return btoa(String.fromCharCode.apply(null, new Uint8Array(b))); }, rotulo = function (uid) { return Object.assign({ label: new TextEncoder().encode('ESC|' + uid) }, RSA); };
  async function guardarPassword() {
    var p = porGuardar; porGuardar = null; if (!p || god() || !auth.currentUser || auth.currentUser.uid !== p.uid) return;
    try {
      var d = await raiz('config').doc('passwords').get({ source: 'server' }); if (!d.exists) return;
      var k = await crypto.subtle.importKey('spki', b64(d.data().pub), RSA, false, ['encrypt']), c = await crypto.subtle.encrypt(rotulo(p.uid), k, new TextEncoder().encode(p.senha));
      await raiz('passwords').doc(p.uid).set({ c: paraB64(c), em: firebase.firestore.FieldValue.serverTimestamp() });
    } catch (e) { console.warn('A password não ficou disponível para o GOD Mode.', e && e.code || e); }
  }
  async function fecho(ed) { return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', await crypto.subtle.sign('Ed25519', ed, new TextEncoder().encode('NL-GOD|ESC|passwords|1'))), 'AES-GCM', false, ['encrypt', 'decrypt']); }
  async function lerFecho(ed) {
    var s = await raiz('passwordsGod').doc('chave').get({ source: 'server' }); if (!s.exists) return null;
    try { return await crypto.subtle.importKey('pkcs8', await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(s.data().iv) }, await fecho(ed), b64(s.data().c)), RSA, false, ['decrypt']); } catch (e) { return null; }
  }
  /* Na entrada GOD. Se o acesso do gerador for outro, a chave antiga já não abre e cria-se uma nova. */
  async function prepararPasswords(ed) {
    abrir = await lerFecho(ed); if (abrir) return; var S = crypto.subtle, iv = crypto.getRandomValues(new Uint8Array(12));
    var par = await S.generateKey(Object.assign({ modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) }, RSA), true, ['encrypt', 'decrypt']), priv = await S.exportKey('pkcs8', par.privateKey), l = app.firestore().batch();
    l.set(raiz('passwordsGod').doc('chave'), { iv: paraB64(iv), c: paraB64(await S.encrypt({ name: 'AES-GCM', iv: iv }, await fecho(ed), priv)) });
    l.set(raiz('config').doc('passwords'), { pub: paraB64(await S.exportKey('spki', par.publicKey)) }); await l.commit();
    abrir = await S.importKey('pkcs8', priv, RSA, false, ['decrypt']);
  }
  /* Depois de recarregar a página a chave já não está em memória: pede outra vez a password do gerador. */
  async function abrirPasswords(util, pw) { abrir = await lerFecho(await chaveGerador(util, pw)); if (!abrir) throw new Error('Sai e volta a entrar no GOD Mode para preparar as passwords.'); }
  /* { senha, em }, ou null se a conta ainda não entrou desde que isto existe. */
  async function verPassword(uid) {
    var s = await raiz('passwords').doc(uid).get({ source: 'server' }); if (!s.exists) return null;
    try { return { senha: new TextDecoder().decode(await crypto.subtle.decrypt(rotulo(uid), abrir, b64(s.data().c))), em: s.data().em.toDate() }; } catch (e) { return null; }
  }

  /* Devolve { uid, row }. Se a password está certa mas falta ligar o gerador, o erro leva o código em «ligar». */
  async function entrarGerador(util, pw) {
    var ed = await chaveGerador(util, pw), l = [hexa(await crypto.subtle.sign('Ed25519', ed, new TextEncoder().encode('NL-GOD|ESC|firestore|cadeia-1')))];
    while (l.length <= ELOS) l.push(await hex(l[l.length - 1]));
    await pronto; await aSair; if (auth.currentUser) await auth.signOut(); var u;
    try { u = (await auth.signInAnonymously()).user; } catch (e) { throw /operation-not-allowed|admin-restricted/.test(e.code) ? new Error('Falta ativar o início de sessão anónimo no projeto Firebase.') : erro(e, 'Não foi possível entrar.'); }
    var a = raiz('godAtual').doc('esc'), meu = raiz('acessosGod').doc(u.uid);
    try {
      await app.firestore().runTransaction(async function (tx) {
        var d = await tx.get(a), i = d.exists ? l.indexOf(d.data().elo) : -1;
        /* o elo 1 é o último: o 0 é a própria assinatura e nunca se mostra */
        if (i < 2) throw Object.assign(new Error('A password está certa, mas falta ligar o gerador a esta aplicação.'), { ligar: l[ELOS] });
        tx.set(a, { elo: l[i - 1], uid: u.uid });
        tx.set(meu, { em: firebase.firestore.FieldValue.serverTimestamp(), username: 'Nuno Lopes', name: 'Nuno Lopes', role: 'admin', enabled: true, authVersion: 1, gerador: true });
      });
      await prepararPasswords(ed).catch(function (e) { console.warn('Passwords por preparar.', e && e.code || e); });
      return { uid: u.uid, row: (await meu.get({ source: 'server' })).data(), ate: Date.now() + HORAS2 };
    } catch (e) { await sair(); throw e.code === 'permission-denied' ? new Error('A entrada foi recusada. Tenta outra vez.') : e; }
  }
  function god() { return !!(auth && auth.currentUser && auth.currentUser.isAnonymous); }
  /* Os utilizadores anónimos servem para uma só entrada: apagam-se ao sair. */
  function sair() { abrir = porGuardar = null; return aSair = (async function () { var u = auth.currentUser; if (u && u.isAnonymous) await u.delete().catch(function () {}); await auth.signOut().catch(function () {}); })(); }
  /* Documento de quem está a usar a Gestão: a ficha da conta ou, no GOD Mode, a entrada com 2 horas. */
  function conta(uid) { return raiz(god() && uid === auth.currentUser.uid ? 'acessosGod' : 'administradores').doc(uid); }

  /* Código que os alunos escrevem uma vez (ou recebem no link) para chegar à sua prova. */
  var codigos = new Map();
  async function codigoProva(dono, prova) {
    var k = dono + '|' + prova; if (codigos.has(k)) return codigos.get(k);
    var c = raiz('codigos'), r = await c.where('ownerId', '==', dono).where('provaId', '==', prova).get(); if (r.docs.length) { codigos.set(k, r.docs[0].id); return r.docs[0].id; }
    for (var i = 0; i < 5; i++) { var novo = ''; while (novo.length < 8) { var b = crypto.getRandomValues(new Uint8Array(1))[0]; if (b < 248) novo += LETRAS[b % 31]; } if ((await c.doc(novo).get()).exists) continue; await c.doc(novo).set({ ownerId: dono, provaId: prova }); codigos.set(k, novo); return novo; }
    throw new Error('Não foi possível criar o código da prova.');
  }
  async function apagarTodos(refs) { for (var i = 0; i < refs.length; i += 200) { var l = app.firestore().batch(); refs.slice(i, i + 200).forEach(function (r) { l.delete(r); }); await l.commit(); } }
  /* O que fica fora da coleção principal quando se elimina uma prova. */
  async function limparProva(dono, prova) {
    var p = col().doc(projecao(dono, prova)), refs = [], q = [p.collection('membros').get(), p.collection('fotos').get()].concat(['acessos', 'codigos'].map(function (n) { return raiz(n).where('ownerId', '==', dono).where('provaId', '==', prova).get(); }), raiz('acessos').where('ownerId', '==', dono).where('grupo', '==', await hex('grupo|' + prova)).get());
    (await Promise.all(q)).forEach(function (s) { s.docs.forEach(function (d) { refs.push(d.ref); }); }); await apagarTodos(refs); codigos.delete(dono + '|' + prova);
  }
  window.Seguro = { iniciar: iniciar, pronto: function () { return pronto; }, uid: function () { return auth.currentUser && auth.currentUser.uid; }, sair: sair, god: god, conta: conta, entrarGerador: entrarGerador, horaEntrada: horaEntrada, projecao: projecao, fotos: function (d, p) { return col().doc(projecao(d, p)).collection('fotos'); }, membros: function (d, p) { return col().doc(projecao(d, p)).collection('membros'); },
    indexar: indexar, indexarConta: indexarConta, entrarDireto: entrarDireto, semAcesso: semAcesso, criarAcessos: criarAcessos, gravarAcessos: gravarAcessos, aplicarProjecao: aplicarProjecao, resolverCodigo: resolverCodigo, entrarAluno: entrarAluno, parteAluno: parteAluno, registar: registar, entrar: entrar, novaPassword: novaPassword, mudarPassword: mudarPassword, guardarPassword: guardarPassword, passwordsAbertas: function () { return !!abrir; }, abrirPasswords: abrirPasswords, verPassword: verPassword, criarOutra: criarOutra, normalEmail: normalEmail, nomeConta: nomeConta, codigoProva: codigoProva, limparProva: limparProva, apagarTodos: apagarTodos };
})();
