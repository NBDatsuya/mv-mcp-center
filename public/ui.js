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
    ...document.querySelectorAll('details[open] summary .tool'),
  ].map((e) => e.textContent)
  $('#list').replaceChildren()
  for (const t of tools) {
    const d = element('details', '')
    d.open = opened.includes(t.name)
    const head = element('summary', '')
    head.append(
      element('span', t.name, 'tool'),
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
    selected ??= state.servers[0]?.id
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
    ? changes.map(([k, a]) => k + ' ' + a.join('、')).join(' · ')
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
$('#add').onclick = () => {
  $('#error').textContent = ''
  $('dialog').showModal()
}
$('#cancel').onclick = () => $('dialog').close()
$('form').onsubmit = async (e) => {
  e.preventDefault()
  const id = $('#newid').value
  if (state.servers.some((s) => s.id === id))
    return ($('#error').textContent = '已注册，请在服务列表中重载。')
  $('.primary').disabled = true
  try {
    await reload(id)
    $('dialog').close()
    $('#search').value = ''
    list()
  } catch (err) {
    $('#error').textContent = err.message
  } finally {
    $('.primary').disabled = false
  }
}
await refresh()
setInterval(refresh, 5000)
