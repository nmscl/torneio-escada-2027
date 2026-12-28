/* Exportar e importar alunos em CSV, no separador Alunos da Gestão. Lê o que «Exportar CSV» grava e folhas feitas à mão. */
(function () {
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var limpo = function (v) { return String(v == null ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); };
  var COLUNAS = {
    nome: ['nome', 'nomecompleto', 'nomedoaluno', 'aluno', 'name'], ano: ['ano', 'anodeescolaridade', 'anoescolar', 'escolaridade'], turma: ['turma', 'escalao', 'turmaescalao', 'classe'],
    numero: ['numero', 'n', 'no', 'num', 'nr', 'numerodealuno', 'ndealuno', 'numerodoaluno', 'naluno'], genero: ['escada', 'genero', 'sexo'], estado: ['estado', 'estadodainscricao'],
    nasc: ['nascimento', 'anodenascimento', 'datadenascimento', 'nasc', 'datanascimento', 'anonascimento'], login: ['login', 'utilizador', 'cc', 'username'], pin: ['pin', 'codigopin']
  };

  /* ---------- Ler o ficheiro ---------- */
  function texto(bytes) {
    if (bytes[0] === 0x50 && bytes[1] === 0x4b || bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new Error('Este ficheiro é uma folha de Excel. Abre-o no Excel, escolhe «Guardar como» e o formato CSV, e importa esse ficheiro.');
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (e) { return new TextDecoder('windows-1252').decode(bytes); } /* CSV antigo do Excel */
  }
  function linhas(t) {
    t = t.replace(/^\uFEFF/, ''); var sep = null, m = /^sep=(.)\r?\n/i.exec(t); if (m) { sep = m[1]; t = t.slice(m[0].length); }
    if (!sep) { var conta = { ';': 0, ',': 0, '\t': 0 }, d = false; for (var i = 0; i < t.length; i++) { var c = t[i]; if (c === '"') d = !d; else if (!d && c === '\n' && t.slice(0, i).trim()) break; else if (!d && c in conta) conta[c]++; } sep = Object.keys(conta).sort(function (a, b) { return conta[b] - conta[a]; })[0]; }
    var r = [], l = [], v = '', dentro = false;
    for (var j = 0; j < t.length; j++) {
      var x = t[j];
      if (dentro) { if (x !== '"') v += x; else if (t[j + 1] === '"') { v += '"'; j++; } else dentro = false; }
      else if (x === '"' && !v.trim()) { dentro = true; v = ''; }
      else if (x === sep) { l.push(v); v = ''; }
      else if (x === '\n' || x === '\r') { if (x === '\r' && t[j + 1] === '\n') j++; l.push(v); r.push(l); l = []; v = ''; }
      else v += x;
    }
    l.push(v); r.push(l);
    return r.map(function (a) { return a.map(function (y) { return y.replace(/\s+/g, ' ').trim().replace(/^="([^"]*)"$/, '$1').replace(/^'(?=[=+@-])/, ''); }); }).filter(function (a) { return a.some(Boolean); });
  }
  function genero(v) {
    var x = limpo(v); if (!x) return '';
    for (var g of ['M', 'F']) if (x === limpo(group(g))) return g;
    if (/^(m|h|masc.*|rapaz(es)?|homem|homens)$/.test(x) || /\bmasculin[oa]s?\b/.test(x)) return 'M';
    if (/^(f|fem|femin.*|rapariga(s)?|mulher(es)?)$/.test(x) || /\bfeminin[oa]s?\b/.test(x)) return 'F';
    return '';
  }
  function estadoDe(v) { var x = limpo(v); return /^(official|oficial|validad|inscrit|ativ)/.test(x) ? 'official' : /^(pending|pendente|por validar)/.test(x) ? 'pending' : /^(disqualified|desclassificad)/.test(x) ? 'disqualified' : ''; }
  function ler(t) {
    var ls = linhas(t), topo = ls.findIndex(function (l) { return l.some(function (x) { return COLUNAS.nome.includes(limpo(x).replace(/[^a-z0-9]/g, '')); }); });
    if (topo < 0) throw new Error('O ficheiro precisa de uma linha de títulos com a coluna «Nome». As outras são opcionais: Ano, Turma, Número, Escada, Estado, Nascimento, Login e PIN.');
    var onde = {}; ls[topo].forEach(function (x, i) { var k = limpo(x).replace(/[^a-z0-9]/g, ''); Object.keys(COLUNAS).forEach(function (c) { if (onde[c] === undefined && COLUNAS[c].includes(k)) onde[c] = i; }); });
    var turmas = s().settings.classNames || [], agora = new Date().getFullYear(), cc = new Set((data.credentialRecords || []).map(function (c) { return String(c.login); })), vistos = s().players.map(function (p) { return { nome: limpo(p.name), ano: p.schoolYear || 0, turma: limpo(p.className), numero: p.number || 0, fora: p.status === 'disqualified', aqui: true }; });
    return ls.slice(topo + 1).map(function (l) {
      var v = function (c) { return onde[c] === undefined ? '' : l[onde[c]] || ''; }, a = { nome: v('nome').slice(0, 120), notas: [], marcado: true }; if (!a.nome) return null;
      var inteiro = function (c, min, max, nota) { var x = v(c); if (!x || x === '0') return 0; var n = +(/^\d+/.exec(x) || [NaN])[0]; if (n >= min && n <= max) return n; a.notas.push(nota); return 0; };
      a.turma = v('turma').slice(0, 30); a.ano = inteiro('ano', 1, 12, 'ano por preencher');
      var igual = turmas.find(function (x) { return limpo(x) === limpo(a.turma); }), junto = /^(\d{1,2})\s*[.ºª°]*\s*(?:ano)?\s*([A-Za-z].*)$/.exec(a.turma);
      if (igual) a.turma = igual; else if (!a.ano && junto && +junto[1] >= 1 && +junto[1] <= 12) { a.ano = +junto[1]; a.turma = turmas.find(function (x) { return limpo(x) === limpo(junto[2]); }) || junto[2]; }
      a.numero = inteiro('numero', 1, 999, 'número por preencher');
      var nasc = /(?:^|\D)((?:19|20)\d\d)(?!\d)/.exec(v('nasc')); a.nasc = nasc && +nasc[1] <= agora ? +nasc[1] : 0; if (v('nasc') && !a.nasc) a.notas.push('nascimento por preencher');
      a.genero = genero(v('genero')); a.estado = estadoDe(v('estado')); a.login = v('login'); a.pin = v('pin');
      if (a.login && !/^[A-Za-z0-9._-]{1,18}$/.test(a.login)) { a.notas.push('login inválido, fica sem acesso'); a.login = ''; }
      else if (a.login && a.pin && !/^\d{4,12}$/.test(a.pin)) { a.notas.push('PIN inválido, fica sem acesso'); a.login = ''; }
      else if (a.login && cc.has(a.login)) { a.notas.push('login já usado, fica sem acesso'); a.login = ''; }
      var n = limpo(a.nome), t = limpo(a.turma);
      var igualA = vistos.find(function (p) { return p.nome === n && (!p.turma || !t || p.turma === t) && (!p.ano || !a.ano || p.ano === a.ano); });
      if (igualA) a.repetido = igualA.aqui ? 'Já está inscrito nesta prova' : 'Repetido no ficheiro';
      else if (a.ano && t && a.numero && vistos.some(function (p) { return !p.fora && p.ano === a.ano && p.turma === t && p.numero === a.numero; })) a.repetido = 'Já há um aluno com este ano, turma e número';
      if (a.estado === 'disqualified') a.notas.push('desclassificado no ficheiro');
      if (a.repetido || a.estado === 'disqualified') a.marcado = false;
      if (a.login && !a.repetido) cc.add(a.login);
      vistos.push({ nome: n, ano: a.ano, turma: t, numero: a.numero, fora: a.estado === 'disqualified' }); return a;
    }).filter(Boolean);
  }

  /* ---------- Escolher os alunos ---------- */
  function escolher(alunos, ficheiro) {
    return new Promise(function (ok) {
      var d = document.createElement('dialog'), r = null, st = s(), semG = alunos.some(function (a) { return !a.genero; }), comE = alunos.some(function (a) { return a.estado; }), rep = alunos.filter(function (a) { return a.repetido; }).length;
      d.className = 'ed-condicoes ed-largo ed-importar'; d.setAttribute('aria-label', 'Importar alunos');
      var opcao = function (n, t, l) { return '<label class="field"><span>' + t + '</span><select name="' + n + '" required>' + l.map(function (x) { return '<option value="' + x[0] + '">' + esc(x[1]) + '</option>'; }).join('') + '</select></label>'; };
      d.innerHTML = '<form class="form-body"><h2>Importar alunos</h2><p>' + (alunos.length === 1 ? '1 aluno' : alunos.length + ' alunos') + ' em ' + esc(ficheiro) + '. Escolhe os que queres inscrever nesta prova.' + (rep ? ' Os repetidos ficaram por marcar.' : '') + '</p>' +
        '<div class="ed-imp-topo"><label class="field"><span>Procurar</span><input type="search" autocomplete="off" placeholder="Nome ou turma"></label><button type="button" class="secondary" data-todos="1">Marcar todos</button><button type="button" class="secondary" data-todos="">Desmarcar todos</button></div>' +
        '<div class="ed-imp-lista">' + alunos.map(function (a, i) {
          var info = [a.ano ? a.ano + '.º' + (a.turma ? ' ' + a.turma : '') : a.turma, a.numero ? 'n.º ' + a.numero : '', a.genero ? group(a.genero) : 'sem escada', a.login ? 'login ' + a.login : ''].filter(Boolean).join(' · ');
          return '<label><input type="checkbox" value="' + i + '"' + (a.marcado ? ' checked' : '') + '><span><strong>' + esc(a.nome) + '</strong><small class="muted">' + esc(info) + '</small>' + (a.repetido || a.notas.length ? '<small class="ed-imp-nota">' + esc([a.repetido].concat(a.notas).filter(Boolean).join(' · ')) + '</small>' : '') + '</span></label>';
        }).join('') + '</div>' +
        '<div class="form-two">' + opcao('inscricao', 'Inscrição', (comE ? [['ficheiro', 'Como está no ficheiro']] : []).concat([['yes', 'Inscrever e validar'], ['no', 'Guardar para validar']])) + (semG ? opcao('genero', 'Escada dos que não a têm no ficheiro', [['', 'Escolher…'], ['M', group('M')], ['F', group('F')]]) : '') + '</div>' +
        '<p class="ed-erro" role="alert"></p><div class="actions"><button type="submit"></button><button type="button" class="secondary" data-cancelar>Cancelar</button></div></form>';
      var caixas = Array.from(d.querySelectorAll('.ed-imp-lista input')), erro = d.querySelector('.ed-erro'), botao = d.querySelector('[type=submit]'), sg = d.querySelector('[name=genero]');
      var marcados = function () { return caixas.filter(function (c) { return c.checked; }).map(function (c) { var a = alunos[+c.value]; return Object.assign({}, a, { genero: a.genero || (sg ? sg.value : '') }); }); };
      function contas() {
        var l = marcados(), e = ''; botao.disabled = !l.length; botao.textContent = l.length === 1 ? 'Importar 1 aluno' : 'Importar ' + l.length + ' alunos';
        if (sg) { var falta = caixas.some(function (c) { return c.checked && !alunos[+c.value].genero; }); sg.closest('label').hidden = !falta; sg.required = falta; }
        if (st.players.length + l.length > 250) e = 'Cada prova tem no máximo 250 inscrições e esta já tem ' + st.players.length + '. Desmarca alguns alunos.';
        ladderKeys(st).forEach(function (k) {
          var livres = Math.max(0, st.settings.rules.capacity - st.players.filter(function (p) { return ladderOf(st, p) === k && p.status !== 'disqualified'; }).length), n = l.filter(function (a) { return a.genero && ladderOf(st, { gender: a.genero }) === k; }).length;
          if (!e && n > livres) e = (st.settings.mixed === true ? 'A escada' : group(k)) + ' tem ' + (livres === 1 ? '1 lugar livre' : livres + ' lugares livres') + ' e escolheste ' + n + '. Desmarca alguns alunos ou aumenta o limite de alunos por escada em Personalização.';
        });
        erro.textContent = e; if (e) botao.disabled = true;
      }
      d.addEventListener('change', contas);
      d.querySelector('[type=search]').oninput = function () { var q = limpo(this.value); caixas.forEach(function (c) { var l = c.closest('label'); l.hidden = !!q && !limpo(l.textContent).includes(q); }); };
      d.querySelector('[type=search]').onkeydown = function (ev) { if (ev.key === 'Enter') ev.preventDefault(); };
      /* Só mexe nos que estão à vista; «Marcar todos» deixa os repetidos por marcar */
      d.querySelectorAll('[data-todos]').forEach(function (b) { b.onclick = function () { caixas.forEach(function (c) { if (!c.closest('label').hidden) c.checked = !!b.dataset.todos && (!alunos[+c.value].repetido || c.checked); }); contas(); }; });
      d.querySelector('[data-cancelar]').onclick = function () { d.close(); }; d.onclose = function () { d.remove(); ok(r); };
      d.querySelector('form').onsubmit = function (ev) { ev.preventDefault(); var i = d.querySelector('[name=inscricao]').value; r = marcados().map(function (a) { return Object.assign(a, { validar: i === 'ficheiro' ? (a.estado === 'pending' ? 'no' : 'yes') : i }); }); d.close(); };
      contas(); document.body.append(d); d.showModal();
    });
  }

  /* ---------- Gravar ---------- */
  async function gravar(prova, escolhidos, dizer) {
    var feitos, falhas, alvo = await fbTarget(prova);
    /* Uma só gravação para todos. Quem não puder ser inscrito fica de fora, com o motivo. */
    await fbMutate(prova, undefined, async function (v) {
      feitos = []; falhas = []; var antes = v.state.audit.slice();
      escolhidos.forEach(function (a) {
        var n = v.state.players.length;
        try { feitos.push({ id: fbStudentChange(v.state, 'register', { name: a.nome, className: a.turma, schoolYear: a.ano, number: a.numero, birth: a.nasc, gender: a.genero, validateNow: a.validar }), a: a }); }
        catch (e) { v.state.players.length = n; falhas.push(a.nome + ': ' + e.message); }
      });
      if (!feitos.length) return { noChange: true, skipAutoSchedule: true };
      v.state.audit = [{ id: crypto.randomUUID(), date: new Date().toISOString(), text: 'Importação de CSV: ' + feitos.length + (feitos.length === 1 ? ' aluno inscrito' : ' alunos inscritos') }].concat(antes);
      return { ok: true, skipAutoSchedule: true };
    });
    var com = feitos.filter(function (x) { return x.a.login; }), faltam = 0;
    if (com.length) try {
      var col = db.collection('alunos');
      for (var i = 0; i < com.length; i += 5) await Promise.all(com.slice(i, i + 5).map(function (x) { return col.doc(x.id).set({ semAcesso: true, acessoPendente: { cc: x.a.login, pin: x.a.pin || String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0') } }, { merge: true }); }));
      faltam = (await Seguro.criarAcessos(alvo.profile.uid, alvo.provaId, function (f, t) { dizer('Acessos dos alunos: ' + f + ' de ' + t + '…'); })).faltam;
    } catch (e) { faltam = com.length; console.warn('Acessos por criar.', e && e.code || e); }
    return { ultimo: feitos.length ? feitos[feitos.length - 1].id : '', feitos: feitos.length, falhas: falhas, faltam: faltam };
  }
  function pedir() {
    return new Promise(function (ok) { var i = document.createElement('input'); i.type = 'file'; i.accept = '.csv,.txt,.tsv,text/csv,text/plain'; i.onchange = function () { ok(i.files[0] || null); }; i.oncancel = function () { ok(null); }; i.click(); });
  }
  async function importar() {
    if (tournamentStatus(s().settings) === 'finished') throw new Error('O torneio está terminado. Reabre-o para inscrever alunos.');
    var prova = selectedTournament, f = await pedir(); if (!f) return;
    if (f.size > 2e6) throw new Error('O ficheiro é demasiado grande para uma lista de alunos.');
    var bytes = new Uint8Array(await f.arrayBuffer()); if (selectedTournament !== prova) return;
    var alunos = ler(texto(bytes)); if (!alunos.length) throw new Error('O ficheiro não tem alunos.');
    if (alunos.length > 1000) throw new Error('O ficheiro tem mais de 1000 alunos. Divide-o em partes.');
    var l = await escolher(alunos, f.name); if (!l || !l.length) return;
    var d = document.createElement('dialog'), r; d.className = 'ed-condicoes'; d.innerHTML = '<div class="form-body"><h2>A importar alunos</h2><p role="status">A gravar as inscrições…</p><p class="muted">Não feches esta página.</p></div>'; d.oncancel = function (ev) { ev.preventDefault(); }; document.body.append(d); d.showModal();
    try { r = await gravar(prova, l, function (t) { d.querySelector('p').textContent = t; }); } catch (e) { d.remove(); throw e; }
    /* A leitura logo a seguir ainda pode trazer a lista anterior: espera que os novos apareçam */
    for (var k = 0; k < 12; k++) { await refresh(true).catch(function (e) { console.warn(e); }); if (!r.ultimo || selectedTournament !== prova || data && data.state.players.some(function (p) { return p.id === r.ultimo; })) break; await new Promise(function (ok) { setTimeout(ok, 250); }); }
    var frase = r.feitos === 1 ? '1 aluno importado.' : r.feitos + ' alunos importados.';
    if (!r.falhas.length && !r.faltam) { d.remove(); notice(frase); return; }
    d.oncancel = null; d.onclose = function () { d.remove(); };
    d.innerHTML = '<div class="form-body"><h2>' + (r.feitos ? frase.slice(0, -1) : 'Nenhum aluno importado') + '</h2>' + (r.falhas.length ? '<p>Ficaram de fora:</p><ul class="ed-imp-falhas">' + r.falhas.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + (r.faltam ? '<p>Ainda faltam criar acessos de alunos, porque o serviço de contas limita quantos se criam por hora. Mais tarde, abre Alunos e carrega em «Criar acessos em falta».</p>' : '') + '<div class="actions"><button type="button">Continuar</button></div></div>';
    d.querySelector('button').onclick = function () { d.close(); };
  }

  /* ---------- Exportar: tudo o que o importar lê, com o login e o PIN ---------- */
  /* O Excel tira zeros à esquerda («001234») e muda números compridos ou parecidos com datas. Escritos como ="001234", ficam tal como são. */
  function acesso(v) { v = String(v || ''); return /^[\d.-]/.test(v) && !/^[1-9]\d{0,9}$/.test(v) ? '="' + v + '"' : v; }
  async function exportar() {
    var st = s(), t = fbTournamentTarget(selectedTournament, profile.uid), ac = new Map((data.credentialRecords || []).map(function (c) { return [c.playerId, c]; }));
    /* Quem ainda espera pela criação do acesso também já tem login e PIN */
    (await Seguro.semAcesso(t.ownerId, t.provaId)).docs.forEach(function (d) { var p = d.data().acessoPendente; if (p && p.cc && !(ac.get(d.id) || {}).login) ac.set(d.id, { login: p.cc, pin: p.pin }); });
    var campo = function (v) { return '"' + String(v).replace(/^([=+@-])/, "'$1").replace(/"/g, '""') + '"'; }, cru = function (v) { return '"' + acesso(v).replace(/"/g, '""') + '"'; };
    var ls = [['Nome', 'Ano', 'Turma', 'Número', 'Escada', 'Estado', 'Nascimento', 'Login', 'PIN'].map(campo)].concat(sortedRegistrationPlayers(st).map(function (p) { var c = ac.get(p.id) || {}; return [p.name, p.schoolYear || '', p.className || '', p.number || '', group(p.gender), p.status, p.birth || ''].map(campo).concat([cru(c.login), cru(c.pin)]); }));
    var url = URL.createObjectURL(new Blob(['\uFEFF' + ls.map(function (l) { return l.join(';'); }).join('\r\n')], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a'); a.href = url; a.download = 'alunos.csv'; a.click(); setTimeout(function () { URL.revokeObjectURL(url); }, 6e4);
    notice('Alunos exportados. O ficheiro tem os logins e os PIN: guarda-o num local seguro.');
  }
  document.addEventListener('click', function (ev) { var x = ev.target.closest('[data-ed=exportar-csv]'); if (x) exportar().catch(function (e) { notice(e.message, true); }); var b = ev.target.closest('[data-ed=importar-csv]'); if (b) importar().catch(function (e) { notice(e.message, true); }); });
})();
