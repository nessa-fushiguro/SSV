const $ = s => document.querySelector(s);

let token = sessionStorage.getItem('ssvToken'), actor;

const notice = (s, bad = false) => {
    $('#notice').textContent = s;
    $('#notice').className = bad ? 'error' : '';
};

async function api(path, method = 'GET', body) {
    const res = await fetch('/api' + path, {
        method,
        headers: {
            ...(token ? { Authorization: 'Bearer ' + token } : {}),
            ...(body ? { 'Content-Type': 'application/json' } : {})
        },
        ...(body ? { body: JSON.stringify(body) } : {})
    });
    const data = await res.json();
    if (!res.ok)
        throw Error(data.error || 'Error');
    return data;
}

const run = fn => async (e) => {
    e?.preventDefault();
    const btn = e?.submitter || e?.currentTarget;
    if (btn instanceof HTMLButtonElement)
        btn.disabled = true;
    try {
        await fn(e);
    }
    catch (err) {
        notice(err.message, true);
    }
    finally {
        if (btn instanceof HTMLButtonElement)
            btn.disabled = false;
    }
};

const el = (tag, text) => {
    const x = document.createElement(tag);
    if (text !== undefined)
        x.textContent = text;
    return x;
};

const today = () => new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);

const time = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

const opts = (arr, label = x => x.name) => arr.map(x => [x._id, label(x)]);

function form(title, fields, action) {
    const f = el('form');
    f.append(el('h2', title));
    for (const [name, label, type = 'text', options] of fields) {
        const l = el('label', label), i = el(Array.isArray(options) ? 'select' : 'input');
        i.name = name;
        i.required = true;
        if (Array.isArray(options)) {
            for (const [value, label] of options) {
                const o = el('option', label);
                o.value = value;
                i.append(o);
            }
        }
        else {
            i.type = type;
            if (type === 'date')
                i.min = today();
            if (type === 'number') {
                i.min = '0.01';
                i.step = 'any';
            }
            if (type === 'file')
                i.accept = '.pdf,.png,.jpg,.jpeg';
        }
        l.append(i);
        f.append(l);
    }
    const b = el('button', 'Guardar');
    f.append(b);
    f.onsubmit = run(async () => {
        const data = Object.fromEntries(new FormData(f));
        for (const [name, , type] of fields)
            if (type === 'number')
                data[name] = Number(data[name]);
        await action(data);
    });
    $('#panels').append(f);
    return f;
}

function table(title, rows, cols, actions) {
    const a = el('article');
    a.append(el('h2', title));
    if (!rows.length)
        a.append(el('p', 'Sin registros.'));
    else {
        const t = el('table'), head = el('tr');
        for (const [label] of cols)
            head.append(el('th', label));
        if (actions)
            head.append(el('th', 'Acción'));
        t.append(head);
        for (const item of rows) {
            const tr = el('tr');
            for (const [, get] of cols)
                tr.append(el('td', String(get(item) ?? '')));
            if (actions) {
                const td = el('td');
                for (const [label, fn] of actions(item)) {
                    const b = el('button', label);
                    b.onclick = run(() => fn(item));
                    td.append(b);
                }
                tr.append(td);
            }
            t.append(tr);
        }
        a.append(t);
    }
    $('#panels').append(a);
}

async function save(path, body, method = 'POST') {
    await api(path, method, body);
    notice('Operación completada.');
    await dashboard();
}

const decisions = (path, x) => x.status === 'pendiente' ? [['Aprobar', () => save(path + '/' + x._id, { status: 'aprobado' }, 'PATCH')], ['Rechazar', () => save(path + '/' + x._id, { status: 'rechazado' }, 'PATCH')]] : [];

const fileData = file => new Promise((resolve, reject) => {
    if (!file || file.size > 1000000)
        return reject(Error('Archivo máximo 1 MB'));
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(file);
});

async function dashboard() {
    actor = await api('/auth/me');
    $('#access').hidden = true;
    $('#dashboard').hidden = false;
    $('#heading').textContent = `${actor.name} | ${actor.role} (${actor.status})`;
    $('#panels').replaceChildren();
    const clinics = await api('/clinicas'), specialists = await api('/especialistas');
    const clinicName = id => clinics.find(x => x._id === id)?.name || id;
    const specialistName = id => specialists.find(x => x._id === id)?.name || id;
    const clinicFields = ['clinic', 'Clínica', 'text', opts(clinics)];
    const specialistFields = ['specialist', 'Especialista', 'text', opts(specialists, x => x.name + ' — ' + x.specialty)];
    if (actor.role === 'admin') {
        const users = await api('/afiliados');
        table('Solicitudes de afiliación', users, [['Nombre', x => x.name], ['Correo', x => x.email], ['Estado', x => x.status]], x => decisions('/afiliados', x));
        form('Registrar clínica', [['name', 'Nombre'], ['address', 'Dirección'], ['start', 'Abre', 'time'], ['end', 'Cierra', 'time']], d => save('/clinicas', d));
        form('Registrar especialista', [['name', 'Nombre'], ['email', 'Correo', 'email'], ['password', 'Contraseña inicial', 'password'], ['specialty', 'Especialidad']], d => save('/especialistas', d));
        form('Asignar especialista', [clinicFields, specialistFields], d => save('/asignaciones', d));
        table('Red médica', specialists, [['Especialista', x => x.name], ['Especialidad', x => x.specialty], ['Clínicas', x => x.clinics.map(clinicName).join(', ')]]);
        const pays = await api('/pagos');
        table('Pagos', pays, [['Afiliado', x => users.find(u => u._id === x.user)?.name || x.user], ['Referencia', x => x.reference], ['Mes', x => x.period], ['Monto', x => x.amount], ['Estado', x => x.status]], x => [['Ver comprobante', async () => {
                    const { proof } = await api('/pagos/' + x._id + '/comprobante');
                    const blob = await (await fetch(proof)).blob();
                    const url = URL.createObjectURL(blob);
                    const a = el('a');
                    a.href = url;
                    a.download = 'comprobante';
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 10000);
                }], ...decisions('/pagos', x)]);
    }
    if (actor.role === 'especialista') {
        const own = specialists.find(x => x._id === actor._id);
        form('Configurar disponibilidad', [['clinic', 'Clínica', 'text', opts(clinics.filter(c => own?.clinics.includes(c._id)))], ['date', 'Fecha', 'date'], ['start', 'Desde', 'time'], ['end', 'Hasta', 'time'], ['duration', 'Duración en minutos', 'number']], d => save('/horarios', d));
        const schedules = await api('/horarios');
        table('Mis horarios', schedules.flatMap(s => s.ranges.map(r => ({
            ...r,
            date: s.date
        }))), [['Fecha', x => x.date], ['Clínica', x => clinicName(x.clinic)], ['Horario', x => time(x.start) + '–' + time(x.end)], ['Minutos', x => x.duration]]);
    }
    if (actor.role === 'usuario') {
        if (actor.status === 'aprobado') {
            form('Presentar comprobante', [['reference', 'Referencia bancaria'], ['amount', 'Monto', 'number'], ['proof', 'Comprobante', 'file']], async (d) => {
                d.proof = await fileData(d.proof);
                await save('/pagos', d);
            });
            const pays = await api('/pagos');
            table('Mis pagos', pays, [['Mes', x => x.period], ['Referencia', x => x.reference], ['Estado', x => x.status]]);
            const search = form('Buscar turnos', [clinicFields, specialistFields, ['date', 'Fecha', 'date']], async (d) => {
                const slots = await api('/disponibilidad?' + new URLSearchParams(d));
                // No mostrar una respuesta anterior si cambió la búsqueda o el panel.
                if (!search.isConnected || Object.entries(d).some(([key, value]) => search.elements[key].value !== value))
                    return;
                $('#slots')?.remove();
                const a = el('article');
                a.id = 'slots';
                a.append(el('h2', 'Turnos disponibles'));
                if (!slots.length)
                    a.append(el('p', 'No hay turnos.'));
                for (const s of slots) {
                    const b = el('button', s.start + '–' + s.end);
                    b.onclick = run(() => save('/citas', {
                        ...d,
                        start: s.start
                    }));
                    a.append(b);
                }
                $('#panels').append(a);
            });
            const filterSpecialists = () => {
                const select = search.elements.specialist;
                const matches = specialists.filter(s => s.clinics.includes(search.elements.clinic.value));
                const options = opts(matches, s => s.name + ' — ' + s.specialty);
                if (!options.length)
                    options.push(['', 'Sin especialistas asignados']);
                select.replaceChildren(...options.map(([value, label]) => new Option(label, value)));
            };
            search.elements.clinic.addEventListener('change', filterSpecialists);
            search.addEventListener('change', () => $('#slots')?.remove());
            filterSpecialists();
        }
        else {
            const a = el('article');
            a.append(el('h2', 'Estado de afiliación'), el('p', 'La afiliación debe ser aprobada antes de solicitar citas o pagos.'));
            $('#panels').append(a);
        }
    }
    table('Clínicas disponibles', clinics, [['Nombre', x => x.name], ['Dirección', x => x.address], ['Horario', x => time(x.start) + '–' + time(x.end)]]);
    const appointments = await api('/citas');
    table('Citas registradas', appointments, [['Fecha', x => x.date], ['Hora', x => time(x.start)], ['Clínica', x => clinicName(x.clinic)], ['Especialista', x => specialistName(x.specialist)], ['Estado', x => x.status]]);
}
$('#login').onsubmit = run(async (e) => {
    const d = await api('/auth/login', 'POST', Object.fromEntries(new FormData(e.target)));
    token = d.token;
    sessionStorage.setItem('ssvToken', token);
    notice('Sesión iniciada.');
    await dashboard();
});
$('#register').onsubmit = run(async (e) => {
    await api('/auth/register', 'POST', Object.fromEntries(new FormData(e.target)));
    e.target.reset();
    notice('Solicitud registrada. Espera la aprobación administrativa.');
});
$('#logout').onclick = run(async () => {
    await api('/auth/logout', 'POST');
    sessionStorage.removeItem('ssvToken');
    token = null;
    actor = null;
    $('#panels').replaceChildren();
    $('#dashboard').hidden = true;
    $('#access').hidden = false;
    notice('Sesión cerrada.');
});
if (token)
    dashboard().catch(e => {
        sessionStorage.removeItem('ssvToken');
        token = null;
        $('#dashboard').hidden = true;
        $('#access').hidden = false;
        notice(e.message, true);
    });
