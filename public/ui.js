const $ = (q) => document.querySelector(q)
const element = (tag, text, cls = '') =>
  Object.assign(document.createElement(tag), {
    textContent: text,
    className: cls,
  })
let state,
  selected,
  last = ''
$('#url').textContent = location.origin + '/mcp'
$('#copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('#url').textContent)
    $('#copy').textContent = '已复制'
  } catch {
    $('#copy').textContent = $('#url').textContent
  }
  setTimeout(() => ($('#copy').textContent = '复制接入地址'), 2000)
}
function draw() {
  const { servers, sessions } = state
  $('.version').textContent = state.version ?? ''
  $('#summary').textContent =
    servers.filter((s) => s.online).length +
    ' 个服务在线　/　' +
    servers.reduce((a, s) => a + (s.online ? s.tools.length : 0), 0) +
    ' 个工具　/　' +
    sessions +
    ' 个会话'
  $('nav').replaceChildren()
  for (const s of servers) {
    const b = element('button', '', s.id === selected ? 'active' : '')
    b.append(
      element('span', '', s.online ? 'dot' : 'dot off'),
      s.id,
      element('span', '', 'spacer'),
      String(s.tools.length),
    )
    b.onclick = () => {
      selected = s.id
      $('#search').value = ''
      $('#notice').textContent = ''
      draw()
    }
    $('nav').append(b)
  }
  const s = servers.find((x) => x.id === selected)
  $('section').hidden = !s
  if (!s) return
  $('#name').textContent = s.id
  $('#state').textContent = s.online ? '在线' : '离线'
  $('#state').className = s.online ? '' : 'down'
  $('#meta').textContent =
    s.transport +
    '  /  ' +
    (s.updated
      ? '上次加载 ' + new Date(s.updated).toLocaleTimeString()
      : '未加载') +
    (s.failed ? '  /  最近加载失败' : '')
  list()
}
function list() {
  const s = state.servers.find((x) => x.id === selected)
  const query = $('#search').value.trim().toLowerCase()
  const tools = s.tools.filter((t) =>
    (t.name + ' ' + (t.description ?? '')).toLowerCase().includes(query),
  )
  $('#count').textContent = '工具定义 · ' + tools.length
  const opened = [
    ...document.querySelectorAll('#list details[open]'),
  ].map((e) => e.dataset.tool)
  $('#list').replaceChildren()
  for (const t of tools) {
    const d = element('details', '')
    d.name = 'service-tools'
    d.dataset.tool = t.name
    d.open = opened.includes(t.name)
    const label = state.exposure.mode === 'native' ? t.name : t.name.slice(s.id.length + 2)
    const head = element('summary', '')
    head.append(
      element('span', label, 'tool'),
      element('small', t.description ?? ''),
    )
    d.append(head, element('pre', JSON.stringify(t.inputSchema, null, 2)))
    $('#list').append(d)
  }
  if (!tools.length)
    $('#list').textContent = query ? '没有匹配的工具' : '暂无工具'
}
async function refresh(force = false) {
  try {
    const r = await fetch('/api/state')
    const data = await r.json()
    $('#network').textContent = '● 本机在线'
    if (!force && last === JSON.stringify(data)) return
    state = data
    last = JSON.stringify(data)
    if (!state.servers.some((s) => s.id === selected)) selected = state.servers[0]?.id
    draw()
  } catch {
    $('#network').textContent = '网关连接中断'
  }
}
async function reload(id) {
  const r = await fetch('/api/reload/' + encodeURIComponent(id), {
    method: 'POST',
    headers: { 'X-mv-mcp-center': 'local' },
  })
  if (!r.ok)
    throw Error(
      r.status === 404
        ? '配置中找不到这个服务名'
        : '加载失败，请检查配置或启动命令。',
    )
  const d = await r.json()
  selected = id
  await refresh(true)
  const changes = [
    ['新增', d.added],
    ['变更', d.changed],
    ['移除', d.removed],
  ].filter(([, a]) => a.length)
  $('#notice').textContent = changes.length
    ? changes.map(([k, a]) => k + ' ' + a.map((name) =>
        state.exposure.mode === 'native' ? name : name.slice(id.length + 2)).join('、')).join(' · ')
    : '已重载，工具定义没有变化。'
}
$('#reload').onclick = async (e) => {
  const b = e.currentTarget
  b.disabled = true
  b.textContent = '正在重载…'
  try {
    await reload(selected)
  } catch (err) {
    $('#notice').textContent = err.message
    await refresh(true)
  } finally {
    b.disabled = false
    b.textContent = '↻　重载服务'
  }
}
$('#search').oninput = list
const TOAST_DURATION_MS = 3500
let toastTimer
$('#add').onclick = () => {
  $('#toast').textContent = ''
  $('#error').textContent = ''
  $('form').reset()
  $('#existing').onchange()
  $('dialog').showModal()
}
$('#existing').onchange = () => {
  const existing = $('#existing').checked
  $('#newurl').disabled = existing
  $('.primary').textContent = existing ? '读取并注册' : '连接并注册'
}

/** Keep registration and removal separate from reloading an existing definition. */
async function changeService(id, url) {
  const path = url ? '/api/servers' : '/api/servers/' + encodeURIComponent(id)
  const response = await fetch(path, {
    method: url ? 'POST' : 'DELETE',
    headers: { 'x-mv-mcp-center': 'local', 'content-type': 'application/json' },
    body: url ? JSON.stringify({ id, url }) : undefined,
  })
  if (!response.ok) throw Error((await response.json()).error || '操作失败，请检查服务状态')
  selected = url ? id : undefined
  $('#search').value = ''
  await refresh(true)
  $('#notice').textContent = id + (url ? ' 已注册' : ' 已注销')
}
$('#remove').onclick = () => {
  const id = selected
  $('#impact').textContent = '确认从配置中移除 ' + id + '？所有客户端将无法再调用它，正在执行的调用会继续完成。'
  $('#remove-error').textContent = ''
  $('#confirm').showModal()
  $('#disconnect').onclick = async () => {
    $('#disconnect').disabled = true
    try {
      await changeService(id)
      $('#confirm').close()
    } catch (error) {
      $('#remove-error').textContent = error.message
    } finally {
      $('#disconnect').disabled = false
    }
  }
}
$('#keep').onclick = () => $('#confirm').close()
$('#cancel').onclick = () => $('dialog').close()
$('dialog').oncancel = (event) => {
  if ($('.primary').disabled) event.preventDefault()
}
$('form').onsubmit = async (e) => {
  e.preventDefault()
  if ($('.primary').disabled) return
  const id = $('#newid').value
  if (!state) return ($('#error').textContent = '请等待网关连接')
  if (state.servers.some((s) => s.id === id))
    return ($('#error').textContent = '已注册，请在服务列表中重载。')
  $('#error').textContent = ''
  for (const control of $('form').elements) control.disabled = true
  $('.primary').setAttribute('aria-busy', 'true')
  $('.primary').textContent = '正在注册…'
  try {
    if ($('#existing').checked) await reload(id)
    else await changeService(id, $('#newurl').value.trim())
    $('dialog').close()
    $('#search').value = ''
    draw()
    clearTimeout(toastTimer)
    $('#toast').textContent = '✓ ' + id + ' 注册成功'
    toastTimer = setTimeout(() => { $('#toast').textContent = '' }, TOAST_DURATION_MS)
  } catch (err) {
    $('#error').textContent = err.message
  } finally {
    for (const control of $('form').elements) control.disabled = false
    $('.primary').removeAttribute('aria-busy')
    $('#existing').onchange()
  }
}
await refresh()
setInterval(refresh, 5000)
