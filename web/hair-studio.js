(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const esc = value => String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const state = {
    taxonomy: null,
    draftId: null,
    generated: false,
    dirty: false,
    busy: false,
    selectedTags: {},
    pendingNewTags: [],
    image: null,
    previewUrl: '',
    originalUrl: '',
  };

  function toast(message) {
    const node = $('toast');
    if (!node) return;
    node.textContent = message;
    node.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => node.classList.remove('show'), 2200);
  }

  function showFatal(message) {
    const banner = $('fatalBanner');
    banner.textContent = message;
    banner.hidden = false;
  }

  function showMessage(text, kind) {
    const node = $('studioMessage');
    node.textContent = text || '';
    node.className = 'studio-message' + (kind ? ' ' + kind : '');
  }

  function setBusy(busy) {
    state.busy = busy;
    updateControls();
  }

  function updateControls() {
    const busy = state.busy;
    const hasZh = $('nameZh').value.trim() && $('promptZh').value.trim();
    $('btnGenerate').disabled = busy || !hasZh;
    $('btnRegenerate').disabled = busy || !state.draftId;
    $('btnPublish').disabled = busy || !state.generated || !state.draftId || state.dirty;
    $('btnCancelDraft').disabled = busy || !state.draftId;
    $('btnAnalyze').disabled = busy;
    $('dirtyHint').hidden = !(state.generated && state.dirty);
    $('btnGenerate').title = hasZh ? '' : '请先填写中文名称与中文描述';
  }

  function markDirty() {
    if (state.generated && !state.dirty) {
      state.dirty = true;
      showMessage('表单已修改，请重新生成预览后再入库。', '');
    }
    updateControls();
  }

  function updateCounters() {
    const zhLen = $('promptZh').value.trim().length;
    const enWords = $('promptEn').value.trim() ? $('promptEn').value.trim().split(/\s+/).length : 0;
    const zhNode = $('promptZhCount');
    const enNode = $('promptEnCount');
    const zhLimit = state.taxonomy ? state.taxonomy.limits.prompt_zh : 300;
    const enLimit = state.taxonomy ? state.taxonomy.limits.prompt_en_words : 600;
    zhNode.textContent = `${zhLen} / ${zhLimit} 字`;
    zhNode.classList.toggle('over', zhLen > zhLimit);
    enNode.textContent = `${enWords} / ${enLimit} 词`;
    enNode.classList.toggle('over', enWords > enLimit);
    updateControls();
  }

  function selectedFor(groupId) {
    if (!state.selectedTags[groupId]) state.selectedTags[groupId] = [];
    return state.selectedTags[groupId];
  }

  function renderTagGroups() {
    const taxonomy = state.taxonomy;
    if (!taxonomy) return;
    $('tagGroups').innerHTML = taxonomy.groups.map(group => {
      const pending = state.pendingNewTags.filter(item => item.group === group.id).map(item => item.name);
      const allTags = [...group.tags, ...pending];
      const selected = selectedFor(group.id);
      const chips = allTags.map(tag => {
        const isNew = pending.includes(tag);
        const active = selected.includes(tag);
        return `<button type="button" class="studio-tag-chip ${active ? 'selected' : ''} ${isNew ? 'is-new' : ''}" data-tag-group="${esc(group.id)}" data-tag="${esc(tag)}" aria-pressed="${active}">${esc(tag)}</button>`;
      }).join('');
      return `<div class="studio-tag-group">
        <div class="studio-tag-group-title">${esc(group.name_zh)}${selected.length ? ` · 已选 ${selected.length}` : ''}</div>
        <div class="studio-tag-chips">${chips}</div>
      </div>`;
    }).join('');
    $('pendingNewTags').innerHTML = state.pendingNewTags.map(item => {
      const group = taxonomy.groups.find(g => g.id === item.group);
      return `<span class="studio-pending-tag">新标签 · ${esc(group ? group.name_zh : item.group)} · ${esc(item.name)}<button type="button" data-remove-new-tag="${esc(item.group)}::${esc(item.name)}" title="移除新标签">×</button></span>`;
    }).join('');
  }

  function readAliases() {
    return $('aliases').value.split(/[,，、;；\n]+/).map(s => s.trim()).filter(Boolean);
  }

  function getForm() {
    const tags = {};
    for (const group of (state.taxonomy ? state.taxonomy.groups : [])) {
      tags[group.id] = [...selectedFor(group.id)];
    }
    return {
      name_zh: $('nameZh').value.trim(),
      name_en: $('nameEn').value.trim(),
      prompt_zh: $('promptZh').value.trim(),
      prompt_en: $('promptEn').value.trim(),
      gender: $('gender').value,
      length: $('length').value,
      aliases: readAliases(),
      tags,
      new_tags: state.pendingNewTags.map(item => ({group: item.group, name: item.name})),
    };
  }

  function renderPreview() {
    const has = Boolean(state.previewUrl);
    $('previewEmpty').hidden = has;
    $('previewWrap').hidden = !has;
    if (!has) return;
    $('previewImage').src = state.previewUrl;
    const info = state.image || {};
    const size = info.size || (info.width && info.height ? `${info.width}x${info.height}` : '—');
    const mb = info.bytes ? (info.bytes / 1024 / 1024).toFixed(2) + ' MB' : '—';
    const elapsed = info.elapsed_s != null ? `${info.elapsed_s} 秒` : '—';
    $('imageMeta').innerHTML = `
      <span>原图尺寸：<strong>${esc(size)}</strong></span>
      <span>文件大小：<strong>${esc(mb)}</strong></span>
      <span>模型：<strong>${esc(info.model || (state.taxonomy ? state.taxonomy.model : ''))}</strong></span>
      <span>生成耗时：<strong>${esc(elapsed)}</strong></span>
      <span>预览发色：<strong>${esc(info.color_name_zh || '—')}</strong></span>
      <span>草稿编号：<strong>${esc(state.draftId || '—')}</strong></span>
      <span>入库后 ID：<strong>${esc(state.taxonomy ? state.taxonomy.next_id : '—')}</strong></span>`;
  }

  function openModal() {
    if (!state.originalUrl) return;
    const modal = $('studioModal');
    $('studioModalImg').src = state.originalUrl;
    $('studioModalTitle').textContent = ($('nameZh').value.trim() || '原图') + ' · 原图';
    const download = $('studioModalDownload');
    download.href = state.originalUrl;
    download.download = `${state.draftId || 'hair'}.png`;
    modal.hidden = false;
  }

  function closeModal() {
    $('studioModal').hidden = true;
    $('studioModalImg').src = '';
  }

  async function copyOriginal() {
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard || !navigator.clipboard.write) {
      toast('当前浏览器不支持复制图片');
      return;
    }
    try {
      const response = await fetch(state.originalUrl);
      const blob = await response.blob();
      await navigator.clipboard.write([new ClipboardItem({[blob.type || 'image/png']: blob})]);
      toast('原图已复制');
    } catch (_) {
      toast('复制图片失败');
    }
  }

  async function api(path, options) {
    let response;
    try {
      response = await fetch(path, options);
    } catch (_) {
      throw new Error('无法连接本地服务。请通过 start.sh 或「启动 CharacterForge.bat」启动后访问本页面。');
    }
    let data = null;
    try {
      data = await response.json();
    } catch (_) {
      throw new Error(`服务返回异常（HTTP ${response.status}）`);
    }
    if (!response.ok || !data.ok) {
      throw new Error(data && data.error ? data.error : `请求失败（HTTP ${response.status}）`);
    }
    return data;
  }

  function applyTaxonomy() {
    const taxonomy = state.taxonomy;
    $('gender').innerHTML = taxonomy.genders.map(item => `<option value="${esc(item.id)}">${esc(item.label)}</option>`).join('');
    $('length').innerHTML = taxonomy.lengths.map(value => `<option value="${esc(value)}">${esc(value)}</option>`).join('');
    const colorOptions = (taxonomy.color_groups || []).map(group => `<optgroup label="${esc(group.name_zh)}">${(taxonomy.hair_colors || []).filter(color => color.group === group.id).map(color => `<option value="${esc(color.id)}">${esc(color.name_zh)}（${esc(color.name_en)}）</option>`).join('')}</optgroup>`).join('');
    $('hairColor').innerHTML = colorOptions;
    $('hairColor').value = taxonomy.default_color || ((taxonomy.hair_colors || [])[0] || {}).id || '';
    $('newTagGroup').innerHTML = taxonomy.groups.map(group => `<option value="${esc(group.id)}">${esc(group.name_zh)}</option>`).join('');
    $('templatePreview').src = taxonomy.template.url;
    $('modelName').textContent = taxonomy.model;
    const status = $('apiStatus');
    if (taxonomy.api_key_available) {
      status.textContent = '本地服务已连接 · Seedream 5.5 可用';
      status.className = 'studio-status-pill ok';
    } else {
      status.textContent = '本地服务已连接 · 未检测到 VOLCENGINE_API_KEY';
      status.className = 'studio-status-pill warn';
    }
    if (!taxonomy.template.exists) {
      showMessage('缺少三视图模板图 images/hair/modern/templates/mannequin_3view.png', 'error');
    }
    renderTagGroups();
    updateCounters();
  }

  async function loadTaxonomy() {
    state.taxonomy = await api('/api/hair/taxonomy', {cache: 'no-store'});
    applyTaxonomy();
  }

  function resetForm(keepMessage) {
    $('nameZh').value = '';
    $('nameEn').value = '';
    $('promptZh').value = '';
    $('promptEn').value = '';
    $('aliases').value = '';
    $('newTagName').value = '';
    if ($('gender').options.length) $('gender').selectedIndex = 0;
    if ($('length').options.length) $('length').selectedIndex = 0;
    if (state.taxonomy) $('hairColor').value = state.taxonomy.default_color || ((state.taxonomy.hair_colors || [])[0] || {}).id || '';
    state.selectedTags = {};
    state.pendingNewTags = [];
    state.draftId = null;
    state.generated = false;
    state.dirty = false;
    state.image = null;
    state.previewUrl = '';
    state.originalUrl = '';
    $('publishResult').hidden = true;
    renderTagGroups();
    renderPreview();
    updateCounters();
    if (!keepMessage) showMessage('', '');
  }

  async function analyze() {
    const text = [$('nameZh').value.trim(), $('promptZh').value.trim()].filter(Boolean).join('\n');
    if (!text) {
      showMessage('请先填写中文名称或中文描述，再提取标签。', 'error');
      return;
    }
    setBusy(true);
    showMessage('正在根据描述匹配已有标签…', '');
    try {
      const data = await api('/api/hair/analyze', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({text}),
      });
      let added = 0;
      for (const [groupId, tags] of Object.entries(data.tags || {})) {
        const list = selectedFor(groupId);
        for (const tag of tags) {
          if (!list.includes(tag)) { list.push(tag); added += 1; }
        }
      }
      if (data.gender) $('gender').value = data.gender;
      if (data.length) $('length').value = data.length;
      if ((data.aliases || []).length) {
        const current = readAliases();
        for (const alias of data.aliases) {
          if (alias && alias !== $('nameZh').value.trim() && !current.includes(alias)) current.push(alias);
        }
        $('aliases').value = current.join('、');
      }
      renderTagGroups();
      markDirty();
      updateCounters();
      const parts = [];
      if (data.gender) parts.push('性别');
      if (data.length) parts.push('发长');
      if (added) parts.push(`${added} 个新勾选标签`);
      if ((data.aliases || []).length) parts.push(`别名建议：${data.aliases.join('、')}`);
      showMessage(parts.length ? `已根据描述更新：${parts.join('，')}。请检查并调整。` : '未匹配到已有分类标签，请手动选择或添加新标签。', parts.length ? 'ok' : '');
    } catch (error) {
      showMessage(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function generate() {
    const form = getForm();
    if (!form.name_zh || !form.prompt_zh) {
      showMessage('中文名称与中文描述不能为空。', 'error');
      return;
    }
    if (!state.draftId && (!form.name_en || !form.prompt_en)) {
      showMessage('提示：英文名称与英文描述为入库必填项，可以先生成预览，但入库前需要补全。', '');
    }
    setBusy(true);
    showMessage('正在调用 Seedream 5.5 生成三视图（通常 20–60 秒，请勿关闭页面）…', '');
    try {
      const endpoint = state.draftId ? '/api/hair/regenerate' : '/api/hair/generate';
      const payload = Object.assign({}, form);
      payload.color_id = $('hairColor').value;
      if (state.draftId) payload.draft_id = state.draftId;
      const data = await api(endpoint, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(payload),
      });
      state.draftId = data.draft_id;
      state.generated = true;
      state.dirty = false;
      state.image = data.image;
      state.previewUrl = data.preview_url;
      state.originalUrl = data.original_url;
      if (data.draft && data.draft.new_tags) {
        state.pendingNewTags = data.draft.new_tags.slice();
        renderTagGroups();
      }
      renderPreview();
      showMessage('预览已生成。请检查三视图与模板一致性，确认无误后点击「确认入库」。', 'ok');
    } catch (error) {
      showMessage(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function publish() {
    if (!state.draftId || !state.generated || state.dirty) return;
    const name = $('nameZh').value.trim();
    const nextId = state.taxonomy ? state.taxonomy.next_id : '';
    if (!window.confirm(`确认将「${name}」入库？\n将分配 ID ${nextId}，写入数据与图片并运行构建与自动测试。`)) return;
    setBusy(true);
    showMessage('正在入库并运行构建与自动测试…', '');
    try {
      const data = await api('/api/hair/publish', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({draft_id: state.draftId}),
      });
      const result = $('publishResult');
      result.hidden = false;
      result.innerHTML = `已入库：ID ${esc(data.style.id)} · ${esc(data.style.name_zh)}；当前现代发型共 ${esc(data.count)} 款。构建已通过${data.tests_ran ? '，自动测试全部通过' : '（未找到 node，已跳过自动测试）'}。<br><a href="index.html">返回发型库查看</a> · <button type="button" id="btnContinue">继续制作下一款</button>`;
      $('btnContinue').addEventListener('click', async () => {
        resetForm(true);
        try {
          await loadTaxonomy();
        } catch (_) {}
        showMessage('已准备好制作下一款发型。', '');
      });
      showMessage('入库成功。', 'ok');
      state.draftId = null;
      state.generated = false;
      state.dirty = false;
      state.image = null;
      state.previewUrl = '';
      state.originalUrl = '';
      renderPreview();
      try {
        await loadTaxonomy();
      } catch (_) {}
      updateCounters();
      toast('发型已入库');
    } catch (error) {
      showMessage(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function cancelDraft() {
    if (!state.draftId) {
      resetForm();
      return;
    }
    if (!window.confirm('确认取消当前草稿？已生成的预览图和草稿数据将被删除。')) return;
    setBusy(true);
    try {
      await api(`/api/hair/draft/${encodeURIComponent(state.draftId)}`, {method: 'DELETE'});
      resetForm(true);
      showMessage('草稿已取消。', '');
    } catch (error) {
      showMessage(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function addNewTag() {
    const groupId = $('newTagGroup').value;
    const name = $('newTagName').value.trim();
    if (!groupId || !name) {
      showMessage('请选择分组并填写新标签名称。', 'error');
      return;
    }
    if (name.length > 20) {
      showMessage('新标签名称不能超过 20 字。', 'error');
      return;
    }
    const taxonomy = state.taxonomy;
    const exists = taxonomy.groups.some(group => group.tags.includes(name))
      || taxonomy.lengths.includes(name)
      || (taxonomy.unfiltered_tags || []).includes(name)
      || state.pendingNewTags.some(item => item.name === name);
    if (exists) {
      showMessage(`标签「${name}」已存在，请直接勾选或换一个名称。`, 'error');
      return;
    }
    state.pendingNewTags.push({group: groupId, name});
    const list = selectedFor(groupId);
    if (!list.includes(name)) list.push(name);
    $('newTagName').value = '';
    renderTagGroups();
    markDirty();
    showMessage(`已添加新标签「${name}」，入库时会写入对应分组。`, '');
  }

  function bind() {
    $('nameZh').addEventListener('input', () => { markDirty(); updateControls(); });
    $('nameEn').addEventListener('input', markDirty);
    $('promptZh').addEventListener('input', () => { updateCounters(); markDirty(); });
    $('promptEn').addEventListener('input', () => { updateCounters(); markDirty(); });
    $('aliases').addEventListener('input', markDirty);
    $('gender').addEventListener('change', markDirty);
    $('length').addEventListener('change', markDirty);
    $('hairColor').addEventListener('change', markDirty);
    $('btnAnalyze').addEventListener('click', analyze);
    $('btnGenerate').addEventListener('click', generate);
    $('btnRegenerate').addEventListener('click', generate);
    $('btnPublish').addEventListener('click', publish);
    $('btnCancelDraft').addEventListener('click', cancelDraft);
    $('btnAddTag').addEventListener('click', addNewTag);
    $('newTagName').addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); addNewTag(); }
    });
    $('tagGroups').addEventListener('click', event => {
      const chip = event.target.closest('[data-tag-group][data-tag]');
      if (!chip) return;
      const groupId = chip.dataset.tagGroup;
      const tag = chip.dataset.tag;
      const list = selectedFor(groupId);
      const index = list.indexOf(tag);
      if (index >= 0) list.splice(index, 1); else list.push(tag);
      renderTagGroups();
      markDirty();
    });
    $('pendingNewTags').addEventListener('click', event => {
      const button = event.target.closest('[data-remove-new-tag]');
      if (!button) return;
      const [groupId, name] = button.dataset.removeNewTag.split('::');
      state.pendingNewTags = state.pendingNewTags.filter(item => !(item.group === groupId && item.name === name));
      const list = selectedFor(groupId);
      const index = list.indexOf(name);
      if (index >= 0) list.splice(index, 1);
      renderTagGroups();
      markDirty();
    });
    $('previewImage').addEventListener('click', openModal);
    $('btnOpenOriginal').addEventListener('click', openModal);
    $('studioModalClose').addEventListener('click', closeModal);
    $('studioModalCopy').addEventListener('click', copyOriginal);
    $('studioModal').addEventListener('click', event => {
      if (event.target === $('studioModal')) closeModal();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !$('studioModal').hidden) closeModal();
    });
  }

  async function init() {
    bind();
    updateCounters();
    try {
      await loadTaxonomy();
    } catch (error) {
      const status = $('apiStatus');
      status.textContent = '本地服务未连接';
      status.className = 'studio-status-pill warn';
      showFatal(error.message);
      return;
    }
    updateControls();
  }

  init();
})();
