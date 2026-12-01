'use strict';

// Supabase-backed preview. A room UUID in the link grants edit access.
const cloudConfig = window.qreaseeCloudConfig;
let deltaRpcAvailable = true;
document.querySelector('#share').hidden = false;
document.querySelector('#copy-link').disabled = false;
window.qreaseeCloudPost = true;

async function cloudRpc(name, parameters) {
  const session = window.qreaseeAuth ? await window.qreaseeAuth.session() : null;
  const response = await fetch(cloudConfig.url + '/rest/v1/rpc/' + name, {
    method: 'POST',
    headers: { apikey: cloudConfig.key, 'Content-Type': 'application/json',
      ...(session ? { Authorization: 'Bearer ' + session.access_token } : {}) },
    body: JSON.stringify(parameters),
    signal: AbortSignal.timeout(10000)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.message || 'Supabase tidak tersedia.');
    error.status = response.status;
    throw error;
  }
  return payload;
}

async function cloudExchange(parameters) {
  if (deltaRpcAvailable) {
    try {
      return await cloudRpc('qreasee_exchange_delta', parameters);
    } catch (error) {
      const missing = /could not find the function|schema cache/i.test(String(error.message));
      if (!missing) throw error;
      deltaRpcAvailable = false;
    }
  }
  return cloudRpc('qreasee_exchange', parameters);
}

function cloudChanges(payload) {
  if (!payload) return null;
  if (payload.delta) {
    const meta = payload.meta || {};
    const put = Array.isArray(payload.objects?.put) ? payload.objects.put : [];
    const remove = Array.isArray(payload.objects?.remove) ? payload.objects.remove : [];
    const meshes = demoMeshes({sheet: meta.sheet || {cut_height: 1.2}, objects: put});
    return {
      delta: true,
      revision: payload.revision,
      meta,
      objects: {put, remove},
      meshes: {put: put.map((object, index) => ({id: object.id, mesh: meshes.meshes[index]})), remove},
      plans: {put: put.map((object, index) => ({id: object.id, plan: meshes.plans[index]})), remove}
    };
  }
  if (payload.document) return {document: payload.document, ...demoMeshes(payload.document)};
  return null;
}

window.qreaseeDemoPost = async (url, request) => {
  try {
    if (url === '/api/rooms') {
      const document = await seedDocument();
      if (request.blank) {
        document.objects = [];
        document.comments = [];
        document.sections = [];
        document.share = {role:'edit'};
        document.sheet.title = 'Proyek tanpa judul';
      }
      const room = await cloudRpc('qreasee_create_room', { p_document: document });
      return { code: 201, data: { room } };
    }
    const room = url.match(/^\/api\/rooms\/([0-9a-f-]+)$/i)?.[1];
    if (!room) return { code: 404, data: { error: 'Ruang tidak ditemukan.' } };
    const payload = await cloudExchange({
      p_room: room, p_client: request.client, p_name: request.name || 'Tamu',
      p_revision: request.revision, p_edit: request.edit || null, p_cursor: request.cursor || null
    });
    return { code: 200, data: {
      changes: cloudChanges(payload),
      peers: payload.peers || [], online_count: payload.online_count,
      topology: { added: [], removed: [] },
      can_manage: Boolean(payload.can_manage), role: payload.role || 'edit'
    } };
  } catch (error) {
    const commentError=['invalid_comment','invalid_target','comment_limit','invalid_share','invalid_sheet'].includes(error.message);
    const accessError=['forbidden','forbidden_project_name','read_only','comment_only'].includes(error.message);
    const limited=error.message === 'rate_limited' || error.message === 'room_limit';
    const code = error.message === 'room_missing' ? 404 : error.message === 'conflict' ? 409 :
      commentError ? 422 : accessError ? 403 : limited ? 429 :
      error.message === 'login_required' || error.status === 401 || error.status === 403 ? 401 : 503;
    let changes;
    if (code === 409) {
      try {
        const latest = await cloudExchange({
          p_room: url.slice('/api/rooms/'.length), p_client: request.client,
          p_name: request.name || 'Tamu', p_revision: null, p_edit: null,
          p_cursor: request.cursor || null
        });
        changes = cloudChanges(latest);
      } catch { /* The next poll will retry. */ }
    }
    return { code, data: { error: code === 503 ? 'Ruang bersama belum siap: ' + error.message :
      code === 401 ? 'Sesi berakhir. Masuk kembali dengan Google.' :
      code === 429 ? 'Batas pembuatan proyek tercapai. Coba lagi nanti.' :
      code === 403 ? (error.message === 'forbidden_project_name' ? 'Hanya pemilik proyek yang dapat mengganti nama proyek.' :
        error.message === 'forbidden' ? 'Hanya pemilik proyek yang dapat mengubah akses.' :
        error.message === 'comment_only' ? 'Akses ini hanya dapat menambah komentar.' :
        'Akses ini hanya dapat melihat proyek.') :
      code === 422 ? (error.message === 'invalid_target' ? 'Objek komentar sudah berubah atau dihapus. Pilih objek lagi.' :
        error.message === 'comment_limit' ? 'Proyek ini mencapai batas 200 komentar.' :
        error.message === 'invalid_comment' ? 'Komentar tidak valid. Periksa panjang nama, isi, dan sebutan.' :
        'Metadata lembar atau komentar tidak valid.') :
      code === 409 ? 'Objek atau lembar sudah diubah di sesi lain.' : 'Ruang tidak ditemukan.',
      changes, peers: [] } };
  }
};
