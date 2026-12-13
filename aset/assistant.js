/* Fukoria Assistant Interaction Fix v2. Local knowledge + conversation UX. */
(function () {
  'use strict';
  if (document.getElementById('fk-assistant')) return;

  const main = document.querySelector('[data-fk-assistant-mount]') || document.querySelector('main');
  if (!main) {
    console.warn('Fukoria Assistant: area pemasangan tidak ditemukan.');
    return;
  }

  const root = document.createElement('section');
  root.id = 'fk-assistant';
  root.innerHTML = `
    <div class="fk-a-shell">
      <div class="fk-a-head">
        <div class="fk-a-mark">F</div>
        <div><h2>Fukoria Assistant</h2><p class="fk-a-sub">Asisten AI Fukoria untuk pertanyaan umum, informasi Fukoria, dan pendamping aktivitas istirahat.</p></div>
      </div>
      <aside class="fk-a-history" aria-label="Riwayat percakapan"><div class="fk-a-history-head"><strong>Chat dan tugas</strong><button type="button" id="fk-a-new-chat">+ Chat baru</button></div><div id="fk-a-chat-list" class="fk-a-chat-list"></div></aside>
      <div class="fk-a-tools">
        <button type="button" data-prompt="Apa saja aktivitas di Perpustakaan Istirahat?">Aktivitas istirahat</button>
        <button type="button" data-prompt="Bagaimana cara kerja Fukoria Assistant?">Cara kerja</button>
        <button type="button" data-prompt="Bagaimana pengaturan privasinya?">Privasi</button>
        <button type="button" id="fk-a-clear">Arsipkan chat ini</button>
      </div>
      <div class="fk-a-chat" id="fk-a-chat" aria-live="polite" aria-label="Percakapan Fukoria Assistant"></div>
      <form class="fk-a-compose" id="fk-a-form">
        <textarea id="fk-a-input" rows="2" placeholder="Tanyakan sesuatu tentang Fukoria atau hal lainnya..." aria-label="Pesan"></textarea>
        <button type="submit" id="fk-a-send">Kirim</button>
      </form>
      <div class="fk-a-settings">
        <label for="fk-a-privacy">Penyimpanan percakapan:</label>
        <span id="fk-a-status">Menghubungkan penyimpanan akun...</span>
      </div>
      <p class="fk-a-note">Riwayat percakapan akun tersimpan di cloud Firestore dan terikat pada UID Firebase. Mengarsipkan chat hanya menyembunyikannya dari daftar milikmu; admin resmi yang terotorisasi tetap dapat mengakses arsip.</p>
    </div>`;
  main.appendChild(root);

  const chat = root.querySelector('#fk-a-chat');
  const input = root.querySelector('#fk-a-input');
  const privacy = { value: 'cloud' };
  const sendButton = root.querySelector('#fk-a-send');
  const historyKey = 'fk_assistant_history_v1';

  // Endpoint Cloudflare AI
  // Diisi setelah Worker berhasil di-deploy.
  const AI_ENDPOINT = 'https://fukoria-public-ai.nightfriendr.workers.dev/v1/chat'

  let history = [];
  let editingIndex = -1;
  let sending = false;
  let cloudReady = false;
  let cloudChats = [];
  let cloudSaveChain = Promise.resolve();
  const chatList = root.querySelector('#fk-a-chat-list');

  const copySvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2"></rect><path d="M16 8V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h2"></path></svg>';
  const editSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"></path></svg>';

  function readHistory() { history = []; render(); }
  function saveHistory() {
    if (!cloudReady || !window.FukoriaChatStore) {
      showStatus('Penyimpanan cloud belum siap.');
      return Promise.resolve(false);
    }

    // Kunci ID chat dan isi pesan pada saat antrean dibuat.
    const targetChatId = window.FukoriaChatStore.activeId;
    const snapshot = history.slice(-80);

    if (!targetChatId) {
      showStatus('ID percakapan tidak tersedia. Pesan belum disimpan.');
      return Promise.resolve(false);
    }

    cloudSaveChain = cloudSaveChain
      .catch(() => false)
      .then(() => window.FukoriaChatStore.save(snapshot, targetChatId))
      .then(() => {
        showStatus('Riwayat tersimpan di akun.');
        return refreshChatList().then(() => true);
      })
      .catch(error => {
        console.error('Fukoria cloud chat save:', error);
        showStatus('Gagal menyimpan chat ke cloud: ' + (error.message || 'kesalahan jaringan'));
        return false;
      });

    return cloudSaveChain;
  }
  async function refreshChatList() {
    if (!cloudReady || !chatList) return;
    try {
      cloudChats = await window.FukoriaChatStore.list(); chatList.replaceChildren();
      cloudChats.forEach(item => {
        const wrap=document.createElement('div');wrap.className='fk-a-chat-item';
        const open=document.createElement('button');open.type='button';open.className='fk-a-chat-open';open.textContent=item.title||'Percakapan baru';
        open.addEventListener('click', async () => {
          if (sending) {
            showStatus('Tunggu sampai jawaban AI selesai sebelum berpindah chat.');
            return;
          }

          try {
            const saved = await cloudSaveChain;

            if (saved === false) {
              showStatus('Chat saat ini belum berhasil disimpan. Perpindahan dibatalkan.');
              return;
            }

            const doc = await window.FukoriaChatStore.open(item.id);
            history = Array.isArray(doc.messages) ? doc.messages : [];
            render();
            await refreshChatList();
          } catch (e) {
            showStatus(e.message || 'Gagal membuka percakapan.');
          }
        });        const rename=document.createElement('button');rename.type='button';rename.className='fk-a-chat-rename';rename.textContent='⋯';rename.title='Ganti nama';
        rename.addEventListener('click',async()=>{const value=window.prompt('Nama percakapan:',item.title||'Percakapan baru');if(value===null)return;try{await window.FukoriaChatStore.rename(item.id,value);await refreshChatList();}catch(e){showStatus(e.message||'Gagal mengganti nama.');}});
        wrap.append(open,rename);chatList.appendChild(wrap);
      });
    } catch(e){showStatus('Gagal memuat daftar chat: '+(e.message||'kesalahan jaringan'));}
  }
  async function initializeCloudHistory() {
    try {
      if(!window.FukoriaChatStore)throw new Error('Modul penyimpanan chat belum dimuat.');
      await window.FukoriaChatStore.ready();const rows=await window.FukoriaChatStore.list();
      if(rows.length){const current=await window.FukoriaChatStore.open(rows[0].id);history=Array.isArray(current.messages)?current.messages:[];}
      else {
        const created = await window.FukoriaChatStore.create();
        history = [{role:'assistant',text:'Halo! Aku Fukoria Assistant. 👋 Apa yang ingin kamu ketahui?'}];
        await window.FukoriaChatStore.save(history, created.id);
      }
      cloudReady=true;render();await refreshChatList();showStatus('Riwayat terhubung ke akun Firebase.');
    }catch(e){cloudReady=false;showStatus('Penyimpanan cloud tidak tersedia: '+(e.message||'login terverifikasi diperlukan'));}
  }

  function showStatus(message) {
    const status = root.querySelector('#fk-a-status');
    status.textContent = message;
    window.clearTimeout(showStatus.timer);
    showStatus.timer = window.setTimeout(() => {
      status.textContent = cloudReady ? 'Riwayat tersimpan di akun.' : 'Cloud belum terhubung.';
    }, 1800);
  }

  function fallbackCopy(text) {
    const temp = document.createElement('textarea');
    temp.value = text;
    temp.setAttribute('readonly', '');
    temp.style.position = 'fixed';
    temp.style.opacity = '0';
    document.body.appendChild(temp);
    temp.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) { }
    temp.remove();
    return ok;
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        showStatus('Pesan berhasil disalin.');
      } else if (fallbackCopy(text)) {
        showStatus('Pesan berhasil disalin.');
      } else {
        showStatus('Gagal menyalin. Pilih teks lalu tekan Ctrl + C.');
      }
    } catch (_) {
      showStatus(fallbackCopy(text) ? 'Pesan berhasil disalin.' : 'Gagal menyalin pesan.');
    }
  }

  function makeAction(label, svg, className, onClick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'fk-a-action ' + className;
    button.setAttribute('aria-label', label);
    button.setAttribute('data-tooltip', label);
    button.title = label;
    button.innerHTML = svg;
    button.addEventListener('click', onClick);
    return button;
  }

  function render() {
    chat.replaceChildren();
    history.forEach((message, index) => {
      const row = document.createElement('article');
      row.className = 'fk-a-row ' + (message.role === 'user' ? 'fk-a-row-user' : 'fk-a-row-bot');
      const bubble = document.createElement('div');
      bubble.className = 'fk-a-msg ' + (message.role === 'user' ? 'fk-a-user' : 'fk-a-bot');
      bubble.textContent = message.text;
      row.appendChild(bubble);

      const actions = document.createElement('div');
      actions.className = 'fk-a-message-actions';
      actions.appendChild(makeAction('Copy message', copySvg, 'fk-a-copy', () => copyText(message.text)));
      if (message.role === 'user') {
        actions.appendChild(makeAction('Edit message', editSvg, 'fk-a-edit', () => {
          editingIndex = index;
          input.value = message.text;
          input.focus();
          sendButton.textContent = 'Simpan perubahan';
          showStatus('Edit pesan, lalu tekan Simpan perubahan.');
        }));
      }
      row.appendChild(actions);
      chat.appendChild(row);
    });
    chat.scrollTop = chat.scrollHeight;
  }

  function normalize(text) {
    return String(text || '').toLocaleLowerCase('id')
      .replace(/[\u2019']/g, '')
      .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  function matches(text, patterns) {
    return patterns.some(pattern => pattern.test(text));
  }

  function currentDateTime() {
    const now = new Date();
    const day = new Intl.DateTimeFormat('id-ID', { weekday: 'long' }).format(now);
    const date = new Intl.DateTimeFormat('id-ID', {
      day: 'numeric', month: 'long', year: 'numeric'
    }).format(now);
    const time = new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit', minute: '2-digit', hour12: false
    }).format(now);
    return { day, date, time };
  }

  function relativeDateText(offset) {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    const day = new Intl.DateTimeFormat('id-ID', { weekday: 'long' }).format(date);
    const formatted = new Intl.DateTimeFormat('id-ID', {
      day: 'numeric', month: 'long', year: 'numeric'
    }).format(date);
    return { day, date: formatted };
  }

  function previousUserMessage() {
    const messages = history.slice(0, -1);
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'user') return messages[i].text;
    }
    return '';
  }

  function smallTalk(rawQuestion) {
    const text = normalize(rawQuestion);
    if (/^(halo|hai|hi|hello|hey|hei|assalamualaikum|assalamu alaikum|pagi|selamat pagi|siang|selamat siang|sore|selamat sore|malam|selamat malam)$/.test(text)) {
      if (/^(pagi|selamat pagi)$/.test(text)) return 'Selamat pagi! Semoga harimu berjalan lancar. Ada yang ingin kamu bahas?';
      if (/^(sore|selamat sore)$/.test(text)) return 'Selamat sore! Mau ngobrol atau ada hal yang ingin kamu kerjakan?';
      if (/^(malam|selamat malam)$/.test(text)) return 'Selamat malam! Ada yang ingin kamu tanyakan?';
      return 'Halo! 👋 Aku siap menemanimu ngobrol dan membantu sebisaku. Kamu mau membahas Fukoria, aktivitas istirahat, atau hal lain?';
    }
    if (/^(apa kabar|bagaimana kabarmu|kamu apa kabar|how are you)$/.test(text)) return 'Aku siap membantu kapan pun kamu mengirim pesan. Kalau kamu sendiri, bagaimana kabarmu hari ini?';
    if (/^(terima kasih|makasih|makasi|thanks|thank you)( ya)?$/.test(text)) return 'Sama-sama! Kalau ada hal lain yang ingin dibahas, langsung tanyakan saja.';
    if (/^(bye|dadah|sampai jumpa|sampai nanti|goodbye)$/.test(text)) return 'Sampai jumpa! Semoga harimu menyenangkan.';
    if (/^(tes|test|testing|p)$/.test(text)) return 'Pesanmu masuk. Fukoria Assistant berjalan secara lokal dan siap digunakan.';
    if (matches(text, [/^(siapa kamu|kamu siapa|who are you)$/, /^(apa kamu|apakah kamu) (ai|asisten|assistant|robot)$/])) {
      return 'Aku Fukoria Assistant, asisten lokal di dalam aplikasi Fukoria. Saat ini aku memakai aturan pemahaman maksud dan basis pengetahuan lokal, bukan model bahasa besar. Aku tidak memakai API AI atau token berbayar.';
    }
    return null;
  }

  function answer(question) {
    const text = normalize(question);
    const chatty = smallTalk(question);
    if (chatty) return chatty;

    // Questions about the user and device context must be handled before the knowledge base.
    if (matches(text, [
      /\b(siapa saya|siapa aku|kamu tahu siapa saya|kamu tahu siapa aku|apa kamu tahu tentang saya|apa yang kamu tahu tentang saya|what do you know about me)\b/
    ])) {
      return 'Aku tidak mengetahui identitas asli atau data pribadimu secara otomatis. Aku hanya bisa memahami pesan yang kamu tulis di percakapan ini dan riwayat Assistant yang tersimpan di browser sesuai pilihan penyimpananmu. Aku tidak bisa memastikan siapa dirimu di dunia nyata.';
    }

    if (matches(text, [
      /\b(akses|mengakses|melihat|membaca|mengambil|mengetahui)\b.*\b(informasi|data|akun|identitas|lokasi|pribadi)\b/,
      /\b(informasi|data|akun|identitas|lokasi|pribadi)\b.*\b(akses|mengakses|melihat|membaca|ambil)\b/,
      /\b(apakah|dapatkah|bisakah)\b.*\b(akses|mengakses|melihat|membaca)\b/
    ])) {
      return 'Akses informasiku terbatas. Aku dapat membaca pesan dalam percakapan ini dan riwayat yang disimpan di browser jika tersedia. Versi ini tidak mengirim percakapan ke API AI dan tidak mengambil data akun atau Firestore. Aku juga tidak mengakses kamera, mikrofon, maupun lokasi secara diam-diam.';
    }

    if (matches(text, [
      /\b(aku|saya|kamu|lokasi|posisi)\b.*\b(dimana|di mana|berada|lokasi)\b/,
      /\b(dimana|di mana)\b.*\b(aku|saya|kamu|lokasi)\b/,
      /\b(lokasi|posisi)\b.*\b(saya|aku)\b/
    ])) {
      return 'Aku belum mengetahui lokasimu. Aku tidak membaca GPS atau alamat perangkat secara otomatis. Jika kamu ingin bantuan berdasarkan lokasi, kamu bisa menyebutkan kota atau tempatnya secara langsung.';
    }

    if (matches(text, [/\b(besok|esok|tomorrow)\b/])) {
      const dt = relativeDateText(1);
      return `Besok adalah hari ${dt.day}, ${dt.date}.`;
    }

    if (matches(text, [/\b(kemarin|kelmarin|yesterday)\b/])) {
      const dt = relativeDateText(-1);
      return `Kemarin adalah hari ${dt.day}, ${dt.date}.`;
    }

    if (matches(text, [/\b(lusa)\b/])) {
      const dt = relativeDateText(2);
      return `Lusa adalah hari ${dt.day}, ${dt.date}.`;
    }

    if (matches(text, [
      /\b(hari apa|hari apakah|sekarang hari apa|hari ini|tanggal berapa|tanggal hari ini|sekarang tanggal berapa)\b/
    ])) {
      const dt = currentDateTime();
      return `Menurut tanggal dan waktu pada perangkat ini, sekarang ${dt.day}, ${dt.date}.`;
    }
    if (matches(text, [/\b(jam berapa|pukul berapa|waktu sekarang|sekarang jam berapa)\b/])) {
      const dt = currentDateTime();
      return `Jam pada perangkat ini menunjukkan pukul ${dt.time}.`;
    }

    if (matches(text, [
      /\b(kenapa|mengapa)\b.*\b(saya|aku)\b.*\b(tanya|bertanya|menanyakan)\b/,
      /\b(kenapa|mengapa)\b.*\b(bertanya|menanyakan)\b/
    ])) {
      return 'Aku tidak bisa mengetahui alasanmu bertanya kecuali kamu menceritakannya. Mungkin kamu sedang menguji kemampuanku atau sekadar penasaran, tetapi itu hanya dugaan—bukan sesuatu yang bisa kupastikan.';
    }

    if (matches(text, [
      /\b(siapa|nama)\b.*\b(admin|pendiri|pembuat|pengembang|developer|creator)\b/,
      /\b(admin|pendiri|pembuat|pengembang|developer|creator)\b.*\b(kamu|anda|fukoria)\b/,
      /\b(who made you|who created you)\b/
    ])) {
      return 'Admin resmi proyek Fukoria adalah Muhammad Zain. Aku merupakan Fukoria Assistant yang dikembangkan sebagai bagian dari proyek Fukoria.';
    }

    if (matches(text, [/\b(token|api|biaya|berbayar|kuota)\b/]) && matches(text, [/\b(kamu|assistant|asisten|fukoria|ai|model)\b/])) {
      return 'Jika Cloudflare AI telah dikonfigurasi, akun dengan email terverifikasi dapat menggunakan model AI melalui Worker Fukoria. Penggunaan layanan mengikuti kuota dan ketentuan Cloudflare. Jika layanan tidak tersedia atau akun menggunakan mode tamu, jawaban dibuat di browser menggunakan aturan lokal dan basis pengetahuan aplikasi.';
    }

    if (matches(text, [/\b(apa yang tadi saya tanya|apa yang saya tanyakan sebelumnya|pertanyaan terakhir saya|tadi saya bertanya apa)\b/])) {
      const previous = previousUserMessage();
      return previous ? `Sebelum pertanyaan ini, kamu bertanya: “${previous}”` : 'Belum ada pertanyaan sebelumnya yang tersimpan dalam percakapan ini.';
    }

    if (matches(text, [/\b(kenapa jawabanmu|mengapa jawabanmu|cara kerjamu|bagaimana kamu menjawab|kenapa kamu menjawab)\b/])) {
      return 'Aku mengenali beberapa maksud pertanyaan melalui aturan lokal, lalu mencari topik yang cocok di basis pengetahuan Fukoria. Aku tidak menebak jawaban jika tidak menemukan kecocokan yang cukup. Karena belum memakai Local LLM, percakapan bebas masih terbatas.';
    }

    const previous = previousUserMessage();
    if (previous && /^(kalau besok|terus besok|bagaimana kalau besok|kalau kemarin|terus kemarin)$/.test(text)) {
      if (/\b(tanggal|hari|waktu|jam)\b/.test(normalize(previous))) {
        const dt = relativeDateText(text.includes('kemarin') ? -1 : 1);
        return `Kalau yang kamu maksud tanggalnya, ${text.includes('kemarin') ? 'kemarin' : 'besok'} adalah hari ${dt.day}, ${dt.date}.`;
      }
    }

    // Topic routing uses whole-word matches against titles and tags only.
    // It deliberately avoids substring matching in answer text (e.g. "anda" in "pandangan").
    const data = window.FukoriaAssistantKnowledge || [];
    const words = new Set(text.split(' ').filter(Boolean));
    const stopWords = new Set(['apa', 'apakah', 'bagaimana', 'gimana', 'kenapa', 'mengapa', 'tolong', 'jelaskan', 'beri', 'berikan', 'saya', 'aku', 'kamu', 'anda', 'ini', 'itu', 'yang', 'dan', 'atau', 'untuk', 'dengan', 'tentang', 'dong', 'ya', 'sih', 'bisa', 'dapatkah', 'bisakah', 'cara', 'nya', 'adalah', 'di', 'ke', 'dari', 'pada', 'the', 'how', 'what', 'is', 'are', 'can', 'you', 'me', 'my']);
    const canonicalWords = [...words].map(word => word.replace(/(nya|lah|kah)$/u, match => word.length - match.length >= 3 ? '' : match));
    const queryWords = new Set(canonicalWords.filter(word => word.length > 2 && !stopWords.has(word)));
    let best = null;
    let bestScore = 0;

    for (const item of data) {
      const titleWords = normalize(item.title || '').split(' ').filter(Boolean);
      const tagWords = (Array.isArray(item.tags) ? item.tags : []).flatMap(tag => normalize(tag).split(' '));
      const titleHits = titleWords.filter(word => queryWords.has(word));
      const tagHits = tagWords.filter(word => queryWords.has(word));
      const score = titleHits.length * 3 + new Set(tagHits).size * 2;
      if (score > bestScore) { bestScore = score; best = item; }
    }

    if (best && bestScore >= 2) return best.answer;

    return 'Aku belum punya informasi yang cukup untuk menjawab pertanyaan itu dengan akurat. Aku bisa membantu topik Fukoria, fokus, privasi, dan aktivitas istirahat. Untuk pertanyaan umum atau hal pribadi yang tidak kamu ceritakan, aku akan menjelaskan batas kemampuanku daripada mengarang jawaban.';
  }

  async function getVerifiedIdToken() {
    const auth = window.FukoriaAuth;

    if (!auth || !auth.ready) {
      throw new Error('Autentikasi belum tersedia.');
    }

    const session = await auth.ready;

    if (!session || session.kind !== 'user' || !session.user) {
      throw new Error('Akun bukan akun pengguna terdaftar.');
    }

    const user = session.user;

    if (user.emailVerified !== true) {
      throw new Error('Email belum terverifikasi.');
    }

    if (typeof user.getIdToken !== 'function') {
      throw new Error('Token Firebase tidak tersedia.');
    }

    return await user.getIdToken();
  }

  async function askCloudflare(token) {
    if (!AI_ENDPOINT) {
      throw new Error('Endpoint Cloudflare belum dikonfigurasi.');
    }

    const messages = history.slice(-12).map(message => ({
      role: message.role,
      content: message.text
    }));

    const response = await fetch(AI_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + token
      },
      body: JSON.stringify({ messages })
    });

    let data = {};

    try {
      data = await response.json();
    } catch (_) {
      throw new Error('Respons AI tidak dapat dibaca.');
    }

    if (!response.ok || !data.ok || typeof data.answer !== 'string') {
      throw new Error(
        data.error || ('Permintaan AI gagal (' + response.status + ').')
      );
    }

    return data.answer.trim();
  }

  async function send(text) {
    const value = String(text || '').trim();
    if (!value || sending) return;

    sending = true;
    sendButton.disabled = true;

    try {
      if (editingIndex >= 0) {
        const index = editingIndex;
        history = history.slice(0, index);
        history.push({ role: 'user', text: value });
        editingIndex = -1;
        sendButton.textContent = 'Kirim';
      } else {
        history.push({ role: 'user', text: value });
      }

      input.value = '';
      const userMessageSaved = await saveHistory();
      render();

      if (!userMessageSaved) {
        throw new Error('Pesan belum berhasil disimpan ke cloud. Periksa koneksi dan coba lagi.');
      }

      let responseText = '';

      if (AI_ENDPOINT) {
        const token = await getVerifiedIdToken();
        responseText = await askCloudflare(token);

        if (!responseText) {
          throw new Error('Cloudflare AI mengirim jawaban kosong.');
        }

        showStatus('Jawaban menggunakan Cloudflare AI.');
      } else {
        responseText = answer(value);
        showStatus('Mode lokal aktif. Endpoint AI belum dikonfigurasi.');
      }
      history.push({
        role: 'assistant',
        text: responseText
      });

      const assistantMessageSaved = await saveHistory();
      render();

      if (!assistantMessageSaved) {
        showStatus('Jawaban diterima, tetapi belum berhasil disimpan ke cloud.');
      }

      input.focus();

    } catch (error) {
      console.error('Fukoria Assistant:', error);
      showStatus('AI gagal: ' + (error && error.message ? error.message : 'Terjadi kesalahan saat memproses pesan.'));
    } finally {
      sending = false;
      sendButton.disabled = false;
    }
  }

  root.querySelector('#fk-a-form').addEventListener('submit', event => {
    event.preventDefault();
    send(input.value);
  });

  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      const form = root.querySelector('#fk-a-form');
      if (form.requestSubmit) form.requestSubmit();
      else send(input.value);
    }
    if (event.key === 'Escape' && editingIndex >= 0) {
      editingIndex = -1;
      input.value = '';
      sendButton.textContent = 'Kirim';
      showStatus('Mode edit dibatalkan.');
    }
  });

  root.querySelectorAll('[data-prompt]').forEach(button => {
    button.addEventListener('click', () => send(button.dataset.prompt));
  });

  root.querySelector('#fk-a-clear').addEventListener('click', async () => {
    if (!cloudReady) {
      showStatus('Login dengan email terverifikasi diperlukan untuk mengarsipkan chat.');
      return;
    }

    if (sending) {
      showStatus('Tunggu sampai jawaban AI selesai sebelum mengarsipkan chat.');
      return;
    }

    try {
      const saved = await cloudSaveChain;

      if (saved === false) {
        showStatus('Chat belum berhasil disimpan. Pengarsipan dibatalkan.');
        return;
      }

      const created = await window.FukoriaChatStore.softDelete();

      history = [{
        role: 'assistant',
        text: 'Percakapan baru dimulai. Apa yang ingin kamu bahas?'
      }];

      editingIndex = -1;
      sendButton.textContent = 'Kirim';
      render();

      await window.FukoriaChatStore.save(history, created.id);
      await refreshChatList();

      showStatus('Chat diarsipkan. Isinya tetap tersimpan untuk arsip admin.');
    } catch (e) {
      showStatus('Gagal mengarsipkan chat: ' + (e.message || 'kesalahan'));
    }
  });
  root.querySelector('#fk-a-new-chat').addEventListener('click', async () => {
    if (!cloudReady) {
      showStatus('Login dengan email terverifikasi diperlukan.');
      return;
    }

    if (sending) {
      showStatus('Tunggu sampai jawaban AI selesai sebelum membuat chat baru.');
      return;
    }

    try {
      const saved = await cloudSaveChain;

      if (saved === false) {
        showStatus('Chat sebelumnya belum berhasil disimpan. Chat baru dibatalkan.');
        return;
      }

      const created = await window.FukoriaChatStore.create();

      history = [{
        role: 'assistant',
        text: 'Halo! Percakapan baru dimulai.'
      }];

      editingIndex = -1;
      sendButton.textContent = 'Kirim';
      render();

      await window.FukoriaChatStore.save(history, created.id);
      await refreshChatList();
    } catch (e) {
      showStatus('Gagal membuat chat: ' + (e.message || 'kesalahan'));
    }
  });
  readHistory(); initializeCloudHistory();
})();
