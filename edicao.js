/* Edição 2027: demonstração, ativação, dados, novidades e instalação. Carregado em todas as páginas. */
(function () {
  'use strict';
  var EMAIL = 'nmscl@hotmail.com', DIA = 864e5, DEMO = 5 * DIA, K = 'escada27:';
  var A = window.EscadaAndroid || null, N = window.EscadaApp || (A && { sistema: 'Android', idEquipamento: A.idEquipamento(), lerEstado: function (k) { return A.lerEstado(k) || null; }, guardarEstado: function (k, v) { A.guardarEstado(k, v); }, imprimir: function (t) { A.imprimir(t); }, guardarFicheiro: function (n, m, b) { A.guardarFicheiro(n, m, b); } }) || null;                 /* ponte do computador ou do Android */
  var gestao = !!document.getElementById('admin-login');
  var standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var ler = function (k) { try { return localStorage.getItem(K + k); } catch (e) { return null; } };
  var gravar = function (k, v) { try { localStorage.setItem(K + k, v); } catch (e) {} };
  var guardarNativo = function (k, v) { try { if (N && N.guardarEstado) N.guardarEstado(k, v); } catch (e) {} };
  var lerNativo = function (k) { try { return N && N.lerEstado ? N.lerEstado(k) || null : null; } catch (e) { return null; } };

  /* ---------- Instalação: ícone próprio e abertura sem rede (só no endereço https) ---------- */
  if (!N && location.protocol === 'https:' && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
  if (N && N.sistema === 'Android' || !N && standalone) {
    /* Sem janelas novas: tudo abre na mesma, com botão para voltar. */
    document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[target="_blank"]'); if (a && a.href && new URL(a.href, location.href).origin === location.origin) a.removeAttribute('target'); }, true);
    if (!gestao && sessionStorage.getItem('escada27-gestao-sessao-v1')) addEventListener('DOMContentLoaded', function () { var b = document.createElement('a'); b.className = 'ed-voltar'; b.href = 'index.html'; b.textContent = '‹ Voltar à Gestão'; document.body.append(b); });
  }
  if (N && N.sistema === 'Android') {
    window.print = function () { N.imprimir(document.title); };
    window.escadaImpresso = function () { dispatchEvent(new Event('afterprint')); };
    var clique = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (!this.download || !/^(blob|data):/.test(this.href)) return clique.call(this);
      var nome = this.download;
      fetch(this.href).then(function (r) { return r.blob(); }).then(function (b) { var f = new FileReader(); f.onload = function () { N.guardarFicheiro(nome, b.type || 'application/octet-stream', String(f.result).split(',')[1] || ''); }; f.readAsDataURL(b); });
    };
  }
  if (!gestao) return;

  /* ---------- Demonstração e ativação ---------- */
  /* licenca.js é o módulo comum do Nuno (gerador único); licenca-conta.js liga-o à conta. */
  var equipamento = N ? N.sistema : /iPhone|iPad/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1 ? 'iPhone/iPad' : 'Navegador';
  var CL = LicencaConta({ pintar: function () { pintar(); }, fechada: function (m) { sairCom(m); }, falhou: function () { notice('A chave ficou só neste equipamento. Volta a colá-la quando tiveres internet.', true); },
    licenca: Object.assign({ app: 'ESC', nome: 'Torneio Escada', email: EMAIL, diasDemo: 5, equipamento: equipamento, aoMudar: function () { pintar(); if (typeof profile !== 'undefined' && profile && tab === 'ativacao') render(); } }, {}) });
  var data = function (d) { return d.toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' }); };
  function estado() { var e = CL.lic() ? CL.lic().estado() : { modo: CL.admin() ? 'ativa' : 'sem-conta', admin: CL.admin(), dias: null, fim: null }; e.avisar = e.modo === 'ativa' && e.dias !== null && e.dias <= 30; return e; }
  var utilizavel = function () { return CL.lic() ? CL.lic().pode() : CL.admin(); };
  var dias = function (n) { return n === 1 ? 'falta 1 dia' : 'faltam ' + n + ' dias'; };
  function resumo(e) { return e.admin ? 'Administrador' : e.modo === 'demo' ? 'Demo: ' + dias(e.dias) : e.modo === 'ativa' ? (e.avisar ? 'Renovar: ' + dias(e.dias) : e.fim ? 'Ativada até ' + e.fim.toLocaleDateString('pt-PT') : 'Ativada') : aEspera(e) ? 'A confirmar…' : e.modo === 'ligar' ? 'Ligar à internet' : e.modo === 'sessao' ? (e.motivo === 'limite' ? 'Sem lugar livre' : 'Sessão fechada') : 'Por ativar'; }
  /* chave com limite de sessões, ainda sem a primeira resposta do servidor */
  var esperaDesde = 0;
  function aEspera(e) {
    if (!(e.modo === 'ligar' && !!e.limite && !e.motivo)) { esperaDesde = 0; return false; }
    esperaDesde = esperaDesde || Date.now(); return Date.now() - esperaDesde < 15000; /* sem resposta nenhuma, oferece «Verificar agora» */
  }
  /* [título, texto, botão] do ecrã de bloqueio quando a chave é boa mas falta confirmação */
  function semPasse(e) {
    var g = ' Os teus dados continuam guardados.';
    if (aEspera(e)) return ['A confirmar a licença…', 'Só demora uns segundos.', ''];
    if (e.modo === 'sessao' && e.motivo === 'limite') return ['A licença já está em uso', 'Esta licença já tem ' + e.abertas + ' de ' + e.limite + (e.limite === 1 ? ' sessão aberta' : ' sessões abertas') + '. Fecha a aplicação noutro equipamento e tenta outra vez.' + g, 'Tentar outra vez'];
    if (e.modo === 'sessao') return ['Esta sessão foi fechada', 'Foi fechada por quem gere a licença.' + g, 'Abrir outra vez'];
    if (e.limite) return ['Liga este equipamento à internet', 'Esta licença precisa de internet para abrir e enquanto está a ser usada.' + g, 'Verificar agora'];
    return ['Liga este equipamento à internet', 'A tua chave continua boa, mas passaram mais de 7 dias sem a confirmar pela internet.' + g, 'Verificar agora'];
  }
  function formChave() {
    var mail = 'mailto:' + EMAIL + '?subject=' + encodeURIComponent('Ativação do Torneio Escada 2027') + '&body=' + encodeURIComponent(CL.lic().pedido(CL.ficha().name) + '\nUtilizador: ' + Seguro.nomeConta(CL.ficha().username));
    return '<div class="ed-passo"><p><strong>Envia o código da tua conta a Nuno Lopes</strong><br>' + EMAIL + '</p><div class="ed-codigo"><output>' + CL.lic().codigo + '</output><button type="button" class="secondary" data-ed="copiar">Copiar</button><a class="link-button secondary" href="' + esc(mail) + '">Pedir por email</a></div></div>' +
      '<form class="ed-passo" data-ed-chave><label class="field"><span>Cola aqui a chave que recebeste</span><textarea rows="4" spellcheck="false" autocomplete="off" autocapitalize="characters" required placeholder="NL-ESC-"></textarea></label><p class="ed-erro" role="alert"></p><button type="submit">Ativar</button></form>';
  }

  /* ---------- Cópia dos dados ---------- */
  var descarregar = Contas.descarregar, repor = Contas.repor; /* contas.js */

  /* ---------- Painéis da Gestão ---------- */
  var REG = window.ESCADA_NOVIDADES, VERSAO = REG[0].versao, NOMES = { novo: 'Novo', melhorado: 'Melhorado', corrigido: 'Corrigido' };
  function painelAtivacao() {
    if (CL.admin()) return '<section class="panel"><div class="panel-head"><h2>' + (Seguro.god() ? 'GOD Mode' : 'Conta de administrador') + '</h2></div><div class="form-body"><p class="muted">' + (Seguro.god() ? 'Tens acesso às provas de todas as contas. No separador Contas podes ativá-las. A sessão dura 2 horas.' : 'Esta conta não precisa de chave e tem acesso às provas de todas as contas.') + '</p><p class="muted">Versão ' + VERSAO + '</p></div></section>' + painelDados();
    if (!CL.lic()) return painelDados();
    var e = estado(), t = e.modo === 'ativa' ? 'Conta ativada' : 'Ativar a conta';
    var d = e.modo === 'ativa' ? (e.fim ? 'Ativada até ' + data(e.fim) + '.' : 'Licença sem fim.') + (e.avisar ? ' Pede já a renovação.' : '') + (e.limite ? ' Esta licença permite ' + (e.limite === 1 ? '1 sessão aberta' : e.limite + ' sessões abertas') + ' ao mesmo tempo e precisa de internet durante o uso.' : ' A chave serve em qualquer equipamento onde entres com esta conta e é confirmada pela internet pelo menos de 7 em 7 dias.') : (e.eliminada ? 'A chave desta conta foi eliminada. ' : '') + 'Versão de demonstração com todas as funções até ' + e.fim.toLocaleString('pt-PT', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) + '.';
    var f = formChave();
    return '<section class="panel"><div class="panel-head"><h2>' + t + '</h2></div><div class="form-body"><p class="muted">' + d + '</p>' + (e.modo === 'ativa' && !e.avisar ? '<details><summary>Introduzir outra chave</summary>' + f + '</details>' : f) + '<p class="muted">Versão ' + VERSAO + '</p></div></section>' + painelDados();
  }
  function painelDados() {
    var u = ler('copia');
    return (Seguro.god() ? '' : '<section class="panel space-top"><div class="panel-head"><h2>Password de acesso</h2></div><div class="form-body"><p class="muted">Ao mudares a password, a sessão termina em todos os equipamentos e voltas a entrar com a nova.</p><div class="actions"><button type="button" class="secondary" data-ed="mudar-password">Mudar password</button></div></div></section><section class="panel space-top"><div class="panel-head"><h2>Dados e segurança</h2></div><div class="form-body"><p class="muted">Os dados ficam online. A cópia inclui as provas, os alunos, as fotos e os certificados desta conta, e também os PIN dos alunos: guarda-a num local seguro.</p><p class="muted">' + (u ? 'Última cópia: ' + new Date(u).toLocaleString('pt-PT') + '.' : 'Ainda não descarregaste nenhuma cópia neste dispositivo.') + '</p><div class="actions"><button type="button" class="secondary" data-ed="descarregar">Descarregar cópia</button><button type="button" class="secondary" data-ed="repor">Repor cópia</button></div></div></section>') + (CL.admin() ? '<section class="panel space-top"><div class="panel-head"><h2>Cópia total</h2></div><div class="form-body"><p class="muted">Junta num ficheiro os dados de todas as contas, com alunos, fotografias e PIN: guarda-o num local seguro. As passwords das contas não vão na cópia. Ao repor, escolhes uma conta ou todas.</p><p class="muted">' + (ler('copia-total') ? 'Última cópia total: ' + new Date(ler('copia-total')).toLocaleString('pt-PT') + '.' : 'Ainda não descarregaste nenhuma cópia total neste dispositivo.') + '</p><div class="actions"><button type="button" class="secondary" data-ed="copia-total">Descarregar cópia total</button>' + (Seguro.god() ? '<button type="button" class="secondary" data-ed="repor">Repor cópia</button>' : '') + '</div></div></section>' : '');
  }
  function painelNovidades() {
    return REG.map(function (v) { return '<section class="panel space-bottom"><div class="panel-head"><h2>' + esc(v.versao) + ' · ' + esc(v.titulo) + '</h2><time class="muted" datetime="' + v.data + '">' + new Date(v.data + 'T12:00').toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' }) + '</time></div><div class="form-body">' + Object.keys(NOMES).filter(function (k) { return v[k] && v[k].length; }).map(function (k) { return '<h3 class="ed-tipo ed-' + k + '">' + NOMES[k] + '</h3><ul>' + v[k].map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; }).join('') + '</div></section>'; }).join('');
  }
  window.Edicao = {
    sair: sair, botaoLicenca: function (u) { return '<button type="button" class="secondary" data-ed="licenca-de" data-id="' + esc(u.id) + '">Licença</button>' + (Seguro.god() ? '<button type="button" class="secondary" data-ed="password-de" data-id="' + esc(u.id) + '">Password</button>' : ''); },
    separadores: [['ativacao', 'Ativação e dados'], ['novidades', 'Novidades']],
    painel: function (t) { if (t === 'novidades') { gravar('visto', VERSAO); setTimeout(pintar); return painelNovidades(); } return t === 'ativacao' ? painelAtivacao() : ''; },
    contagem: function () { return ler('visto') === VERSAO ? {} : { novidades: 1 }; },
    entradaAlunos: Contas.entradaAlunos, enderecos: Contas.enderecos, usavel: utilizavel, estado: estado
  };

  /* ---------- Chip, bloqueio e criação de conta ---------- */
  var chip = document.createElement('button'); chip.type = 'button'; chip.className = 'ed-chip';
  chip.onclick = function () { if (typeof profile !== 'undefined' && profile) { tab = 'ativacao'; render(); scrollTo(0, 0); } };
  document.querySelector('.rail-foot').prepend(chip);
  var gate = document.createElement('div'); gate.className = 'ed-gate'; gate.hidden = true; gate.setAttribute('role', 'dialog'); gate.setAttribute('aria-modal', 'true'); document.body.append(gate);
  function pintar() {
    if (!CL.pronta()) { gate.hidden = true; document.documentElement.classList.remove('ed-bloqueado'); document.getElementById('workspace').inert = false; return; }
    var e = estado(); chip.textContent = resumo(e); chip.dataset.modo = e.avisar ? 'avisar' : e.modo;
    var fechar = !utilizavel(); document.documentElement.classList.toggle('ed-bloqueado', fechar);
    var ligar = e.modo === 'ligar' || e.modo === 'sessao' ? semPasse(e) : null, marca = [CL.dona(), e.modo, e.motivo, e.abertas, aEspera(e)].join(), novo = gate.dataset.modo !== marca; gate.dataset.modo = marca;
    if (fechar && (gate.hidden || novo)) gate.innerHTML = '<div class="ed-gate-caixa"><div class="eyebrow">TORNEIO ESCADA 2027</div><h2>' + (ligar ? ligar[0] : e.modo === 'terminada' ? 'Renova a ativação' : 'A demonstração terminou') + '</h2><p>' + (ligar ? ligar[1] : (e.modo === 'terminada' ? 'A chave terminou em ' + data(e.fim) + '.' : e.eliminada ? 'A chave desta conta foi eliminada e a demonstração terminou.' : 'Os 5 dias de demonstração terminaram.') + ' Os teus dados continuam guardados e voltam a abrir com a chave.') + '</p>' + (ligar && !ligar[2] ? '' : ligar ? '<div class="ed-passo"><p class="ed-erro" role="alert"></p><button type="button" data-ed="ligar">' + ligar[2] + '</button></div><details><summary>Introduzir outra chave</summary>' + formChave() + '</details>' : formChave()) + '<button type="button" class="text-button" data-ed="gate-copia">Descarregar uma cópia dos meus dados</button> <button type="button" class="text-button" data-ed="enderecos">Endereços</button><button type="button" class="text-button" data-ed="sair">Sair desta conta</button></div>';
    gate.hidden = !fechar; if (aEspera(e)) setTimeout(pintar, 1500);
    document.getElementById('workspace').inert = fechar;
  }
  /* Entrar e ver a lista de provas é sempre possível; o resto precisa da licença da conta. */
  var original = fbClient.call, sairBase = fbClient.logout, LIVRES = ['userProfile', 'listTournaments', 'listUsers', 'changeOwnPassword'];
  fbClient.call = async function (n, p) {
    await CL.preparar(); if (n === 'userProfile') { await CL.condicoes(); if (!CL.admin()) Seguro.guardarPassword(); } /* só depois de aceites os termos */
    if (LIVRES.indexOf(n) >= 0 || utilizavel()) return original(n, p);
    if (aEspera(estado())) { await new Promise(function (ok) { CL.lic().ligar(ok); }); if (aEspera(estado())) throw new Error('Não foi possível confirmar a licença.'); return fbClient.call(n, p); }
    pintar(); throw new Error(/ligar|sessao/.test(estado().modo) ? 'Falta confirmar a licença pela internet.' : 'A demonstração ou a ativação terminou.');
  };
  fbClient.logout = async function () { CL.largar(); pintar(); var r = await sairBase.apply(fbClient, arguments); contarGod(); await limparEquipamento(); return r; };
  document.addEventListener('submit', function (ev) {
    var f = ev.target.closest('[data-ed-chave]'); if (!f) return; ev.preventDefault();
    var LIC = CL.lic(); if (!LIC) return; var t = f.querySelector('textarea').value, r = LIC.ativar(t);
    if (!r.ok) { f.querySelector('.ed-erro').textContent = r.motivo.replace('Copie-a', 'Copia-a').replace('Envie', 'Envia').replace('peça', 'pede').replace('Peça', 'Pede'); return; }
    pintar(); if (r.info.sessoes && !utilizavel()) { LIC.ligar(function () { pintar(); if (!utilizavel()) return; notice('Aplicação ativada.'); if (profile) render(); }); return; }
    notice(r.info.expires ? 'Aplicação ativada até ' + data(r.info.expires) + '.' : 'Aplicação ativada, sem data de fim.'); if (profile) render();
  });
  document.addEventListener('click', async function (ev) {
    var b = ev.target.closest('[data-ed]'); if (!b) return; var a = b.dataset.ed;
    try {
      if (a === 'copiar') { try { await navigator.clipboard.writeText(CL.lic().codigo); } catch (e) { getSelection().selectAllChildren(b.previousElementSibling); document.execCommand('copy'); } b.textContent = 'Copiado'; setTimeout(function () { b.textContent = 'Copiar'; }, 1800); }
      if (a === 'descarregar') { b.disabled = true; await descarregar(); notice('Cópia descarregada.'); render(); }
      if (a === 'sair') { b.disabled = true; await sair(); b.disabled = false; }
      if (a === 'esqueci') esqueci();
      if (a === 'licenca-de') await formLicenca(b.dataset.id);
      if (a === 'password-de') await formPassword(b.dataset.id);
      if (a === 'mudar-password') await action('ownPassword', '');
      if (a === 'gate-copia') { b.disabled = true; await descarregar(); b.disabled = false; }
      if (a === 'repor') { var i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = function () { if (i.files[0]) repor(i.files[0]).then(function (ok) { if (ok) { notice('Cópia reposta.'); setTimeout(function () { location.reload(); }, 900); } }).catch(function (e) { notice(e.message, true); }); }; i.click(); }
      if (a === 'ligar') { b.disabled = true; b.textContent = 'A verificar…'; CL.lic().ligar(function (ok) {
        pintar(); if (ok || utilizavel()) return; b = gate.querySelector('[data-ed=ligar]'); if (!b) return; var e = estado(); b.disabled = false; b.textContent = semPasse(e)[2];
        b.previousElementSibling.textContent = e.motivo === 'fechada' ? '' : e.motivo === 'limite' ? 'Continua sem lugar livre.' : 'Não foi possível confirmar a chave. Verifica a internet e tenta outra vez.'; }); }
      if (a === 'conta') formConta();
    } catch (e) { b.disabled = false; notice(e.message, true); }
  });
  function janela(html, classe) {
    var d = document.createElement('dialog'); d.className = 'ed-condicoes ' + (classe || ''); d.innerHTML = html; d.onclose = function () { d.remove(); };
    d.addEventListener('click', function (e) { if (e.target.closest('[data-fechar]')) d.close(); }); document.body.append(d); d.showModal(); return d;
  }
  /* Envia o formulário e mostra o erro nele próprio. */
  function aoEnviar(d, f) {
    var fm = d.querySelector('form'); fm.onsubmit = async function (ev) {
      ev.preventDefault(); var bt = fm.querySelector('[type=submit]'), er = fm.querySelector('.ed-erro'); bt.disabled = true; er.textContent = '';
      try { await f(Object.fromEntries(new FormData(fm)), er); } catch (e) { er.textContent = e.message; } bt.disabled = false;
    };
  }
  function formConta() {
    var d = $('#dialog');
    d.innerHTML = '<form class="form-body" data-ed-conta><h2>Criar conta</h2><p class="muted">Só precisas de um utilizador e de uma password. Tens 5 dias para experimentar tudo e depois ativas a conta com uma chave. A conta é criada quando aceitares os termos.</p>' + field('username', 'Utilizador', '', 'text', 'required maxlength="120" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="username"') + field('password', 'Password (8 caracteres ou mais)', '', 'password', 'required minlength="8" maxlength="128" autocomplete="new-password"') + field('repete', 'Repete a password', '', 'password', 'required maxlength="128" autocomplete="new-password"') + '<p class="muted">Guarda bem a password. O criador da aplicação pode vê-la, para te ajudar se a perderes. Não uses a de outros serviços.</p>' + CL.TERMOS + '<p class="ed-erro" role="alert"></p><div class="actions"><button type="submit">Aceitar</button><button type="button" class="secondary" onclick="this.closest(\'dialog\').close()">Recusar</button></div></form>';
    d.showModal();
    aoEnviar(d, async function (v) {
      if (v.password !== v.repete) throw new Error('As duas passwords não são iguais.');
      var u = await Seguro.registar(v.username.trim(), v.username, v.password); await CL.aceitar(u.uid); d.close(); await fbClient.adminLogin(v.username, v.password);
      Contas.mostrarEnderecos(function abrir(n) {
        /* a conta pode ainda estar a abrir quando a pessoa carrega logo em Continuar */
        n = +n || 0; if (typeof profile !== 'undefined' && profile && !$('#workspace').hidden) { tab = 'ativacao'; render(); scrollTo(0, 0); } else if (n < 60) setTimeout(abrir, 250, n + 1);
      });
    });
  }
  function esqueci() {
    var d = janela('<form class="form-body"><h2>Esqueci-me da password</h2><p>Se o teu utilizador é o teu email, escreve-o e recebes um link para escolher uma password nova.</p><label class="field"><span>Email</span><input name="email" type="email" required maxlength="120" autocomplete="email"></label><p class="ed-erro" role="alert"></p><div class="actions"><button type="submit">Enviar link</button><button type="button" class="secondary" data-fechar>Fechar</button></div><hr><p>Se usaste só um nome, pede ajuda a Nuno Lopes, em ' + EMAIL + '. Se ele não puder recuperar a password, cria uma conta nova: as provas e a licença passam para ela.</p><button type="button" class="secondary" data-ed="conta" data-fechar>Criar conta nova</button></form>');
    aoEnviar(d, async function (v) { await Seguro.novaPassword(v.email); d.close(); notice('Se existir uma conta com este email, vais receber um link para escolher uma password nova.'); });
  }

  /* ---------- Entrar e sair ---------- */
  /* Já houve uma conta neste equipamento: não se oferece criar outra, só entrar. */
  function entrada() {
    document.querySelector('.login-note').innerHTML = (ler('teve-conta') ? '<button type="button" class="text-button" data-ed="esqueci">Esqueci-me da password</button>' : '<button type="button" class="text-button" data-ed="conta">Criar conta</button>') + '<button type="button" class="text-button" data-ed="enderecos">Endereços</button><button type="button" class="text-button" data-ed-termos>Termos de utilização</button>';
  }
  async function sair() {
    var falta = [certState, medState].some(function (x) { return x.cloud === 'a' || x.cloud === 'erro'; });
    if (falta && !confirm('Há alterações nos certificados ou nas medalhas que ainda não foram enviadas. Se saíres agora, perdem-se. Sair mesmo assim?')) return;
    await fbClient.logout();
  }
  /* A mensagem repete-se um instante depois: uma leitura que ficou a meio podia tapá-la com o seu erro. */
  function sairCom(m) { return fbClient.logout().then(function () { notice(m, true); setTimeout(function () { if (!fbSession) notice(m, true); }, 1500); }); }
  /* Ao sair não fica no equipamento nada da conta. Os dados estão na nuvem. */
  async function limparEquipamento() {
    var ficam = ['escada27:teve-conta', 'escada27:visto', 'escada27:prova', 'escada27:ligacao', 'escada27-piso'];
    try { Object.keys(localStorage).forEach(function (k) { if (/^escada27[:-]/.test(k) && ficam.indexOf(k) < 0) localStorage.removeItem(k); }); } catch (e) {}
    try { certImages.clear(); certState.design = medState.design = null; certState.key = medState.key = ''; var b = await certStore.open(); b.transaction('kv', 'readwrite').objectStore('kv').clear(); } catch (e) {}
  }
  var entrarBase = fbClient.adminLogin; fbClient.adminLogin = async function () { var r = await entrarBase.apply(fbClient, arguments); gravar('teve-conta', '1'); entrada(); return r; };
  entrada();

  /* ---------- GOD Mode: cinco toques seguidos em «Desenvolvido por Nuno Lopes», na página de entrada ---------- */
  var toques = [], fimGod = null;
  document.querySelector('.public-footer').addEventListener('click', function () {
    if (document.getElementById('login').hidden) return; var t = Date.now(); toques = toques.filter(function (x) { return t - x < 4000; }).concat(t); if (toques.length >= 5) { toques = []; formGod(); }
  });
  function formGod() {
    var d = janela('<form class="form-body"><h2>Entrar</h2><label class="field"><span>Utilizador</span><input name="util" type="text" required autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"></label><label class="field"><span>Password</span><input name="pw" type="password" required autocomplete="off"></label><p class="ed-erro" role="alert"></p><div class="ed-codigo" hidden><output class="ed-elo"></output><button type="button" class="secondary">Copiar</button></div><div class="actions"><button type="submit">Entrar</button><button type="button" class="secondary" data-fechar>Fechar</button></div></form>');
    var c = d.querySelector('.ed-codigo'), bc = c.querySelector('button'), out = c.querySelector('output'); bc.onclick = function () { navigator.clipboard.writeText(out.textContent).then(function () { bc.textContent = 'Copiado'; }, function () { getSelection().selectAllChildren(out); }); };
    aoEnviar(d, async function (v, er) {
      c.hidden = true; er.textContent = 'A confirmar…'; var g;
      try { g = await Seguro.entrarGerador(v.util, v.pw); }
      catch (e) { if (!e.ligar) throw e; c.hidden = false; out.textContent = e.ligar; throw new Error(e.message + ' Copia este código e envia-o ao Claude.'); }
      sessionStorage.setItem(K + 'god-ate', g.ate); d.close(); fbEmitAuth(fbProfile(g.uid, g.row)); contarGod();
    });
  }
  function contarGod() {
    clearTimeout(fimGod); var god = !!fbSession && Seguro.god(); document.documentElement.classList.toggle('ed-god', god); if (!god) return;
    fimGod = setTimeout(function () { sairCom('A sessão acabou ao fim de 2 horas. Volta a entrar para continuar.'); },Math.max(0, sessionStorage.getItem(K + 'god-ate') - Date.now()));
  }
  Seguro.pronto().then(contarGod);
  async function formPassword(id) {
    var u = users.find(function (x) { return x.id === id; }), nome = u ? Seguro.nomeConta(u.username) : '';
    if (!Seguro.passwordsAbertas()) {
      var p = janela('<form class="form-body"><h2>Ver passwords</h2><p class="muted">Escreve outra vez o utilizador e a password do gerador.</p><label class="field"><span>Utilizador</span><input name="util" type="text" required autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"></label><label class="field"><span>Password</span><input name="pw" type="password" required autocomplete="off"></label><p class="ed-erro" role="alert"></p><div class="actions"><button type="submit">Continuar</button><button type="button" class="secondary" data-fechar>Fechar</button></div></form>');
      aoEnviar(p, async function (v, er) { er.textContent = 'A confirmar…'; await Seguro.abrirPasswords(v.util, v.pw); p.close(); await formPassword(id); }); return;
    }
    var r = await Seguro.verPassword(id);
    var d = janela('<div class="form-body"><h2>Password de ' + esc(nome) + '</h2>' + (r ? '<div class="ed-codigo"><output class="ed-password"></output><button type="button" class="secondary">Copiar</button></div><p class="muted">Guardada em ' + r.em.toLocaleString('pt-PT', { dateStyle: 'long', timeStyle: 'short' }) + '. Se o cliente a mudou por email depois disso, aparece a nova quando ele voltar a entrar.</p>' : '<p>Ainda não está disponível. Aparece depois de o cliente entrar na conta com o utilizador e a password.</p>') + '<div class="actions"><button type="button" class="secondary" data-fechar>Fechar</button></div></div>');
    if (!r) return; var o = d.querySelector('output'), bc = d.querySelector('.ed-codigo button'); o.textContent = r.senha;
    bc.onclick = function () { navigator.clipboard.writeText(r.senha).then(function () { bc.textContent = 'Copiado'; }, function () { getSelection().selectAllChildren(o); }); };
  }
  async function formLicenca(id) {
    var col = db.collection('administradores'), l = (await col.get({ source: 'server' })).docs.filter(function (x) { return !x.data().deleted && !x.data().deleting; }), eu = l.find(function (x) { return x.id === id; }); if (!eu) throw new Error('Esta conta já não existe.');
    var f = eu.data(), cod = CL.codigoDe(id, f), nome = function (x) { return esc(Seguro.nomeConta(x.username)); };
    var d = janela('<div class="form-body"><h2>Licença de ' + nome(f) + '</h2>' + (f.role === 'admin' ? '<p>Conta de administrador, sem prazo.</p>' : '<p>' + esc(CL.situacao(id, f)) + '.</p><div class="ed-codigo"><output>' + cod + '</output><button type="button" class="secondary" data-ed="copiar-endereco" data-link="' + cod + '">Copiar</button></div><form class="ed-passo"><label class="field"><span>Chave criada no gerador para este código</span><textarea rows="4" name="chave" spellcheck="false" autocomplete="off" required placeholder="NL-ESC-"></textarea></label><p class="ed-erro" role="alert"></p><button type="submit">Ativar conta</button></form>') +
      '<details><summary>Passar os dados para outra conta</summary><p>Usa quando o cliente perdeu a password e criou uma conta nova. As provas e a licença passam para a conta escolhida, e esta fica vazia.</p><label class="field"><span>Conta que recebe</span><select data-para><option value="">Escolher…</option>' + l.filter(function (x) { return x.id !== id && x.data().role !== 'admin'; }).map(function (x) { return '<option value="' + x.id + '">' + nome(x.data()) + '</option>'; }).join('') + '</select></label><p class="ed-erro" role="alert" data-erro></p><button type="button" class="secondary" data-passar>Passar dados</button></details><div class="actions"><button type="button" class="secondary" data-fechar>Fechar</button></div></div>', 'ed-largo');
    if (d.querySelector('form')) aoEnviar(d, async function (v) {
      var k = CL.lerChave(id, f, v.chave); if (!k) throw new Error('Esta chave não é desta conta ou não está completa.');
      await col.doc(id).update({ 'licenca.chave': k.key }); d.close(); notice('Conta ' + Seguro.nomeConta(f.username) + ' ativada.');
    });
    d.querySelector('[data-passar]').onclick = async function () {
      var b = this, p = d.querySelector('[data-para]').value, er = d.querySelector('[data-erro]'); if (!p) { er.textContent = 'Escolhe a conta que recebe.'; return; } b.disabled = true; er.textContent = '';
      try { if (await Contas.passarDados(id, p)) { d.close(); notice('Dados passados.'); await refreshUsers(); tournaments = (await client.call('listTournaments')).tournaments; tournamentOptions(); } } catch (e) { er.textContent = e.message; } b.disabled = false;
    };
  }
  pintar(); setInterval(pintar, 6e4); addEventListener('focus', pintar); addEventListener('online', function () { var LIC = CL.lic(); if (LIC && estado().motivo !== 'fechada') LIC.ligar(); }); /* uma sessão fechada por quem gere a licença só reabre a pedido */
})();
