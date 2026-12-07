import { assert, text, email, hash, id, date, minute, clock, instant, period, range, decision, slots, minutes, paymentAmount, paymentProof } from '../../domain/rules.js';

const role = (a, ...roles) => assert(roles.includes(a.role), 'Acceso denegado', 403);

const approved = a => {
    role(a, 'usuario');
    assert(a.status === 'aprobado', 'Afiliación no aprobada', 403);
};

const eq = (a, b) => String(a) === String(b);

const publicAccount = a => ({
    _id: a._id,
    name: a.name,
    specialty: a.specialty
});

export function operations(r, now = () => new Date()) {
    return {
        async users(a) {
            role(a, 'admin');
            return r.accounts('usuario');
        },
        async reviewUser(a, b, p) {
            role(a, 'admin');
            const result = await r.reviewAccount(id(p.id), decision(b.status));
            assert(result, 'Solicitud inexistente o ya revisada', 409);
            return result;
        },
        async clinics(a) {
            return r.clinics();
        },
        async createClinic(a, b) {
            role(a, 'admin');
            const start = minute(b.start), end = minute(b.end);
            assert(start < end, 'Horario inválido');
            return r.createClinic({
                name: text(b.name, 'Nombre'),
                address: text(b.address, 'Dirección'),
                start,
                end,
                active: true
            });
        },
        async specialists(a, b, q) {
            const all = await r.accounts('especialista');
            const clinic = q.clinic === undefined ? null : id(q.clinic);
            const links = await r.links(clinic);
            return all.filter(s => !clinic || links.some(l => eq(l.specialist, s._id))).map(s => ({
                ...publicAccount(s),
                clinics: links.filter(l => eq(l.specialist, s._id)).map(l => l.clinic)
            }));
        },
        async createSpecialist(a, b) {
            role(a, 'admin');
            return r.createAccount({
                name: text(b.name, 'Nombre'),
                email: email(b.email),
                passwordHash: await hash(b.password),
                specialty: text(b.specialty, 'Especialidad'),
                role: 'especialista',
                status: 'aprobado'
            });
        },
        async link(a, b) {
            role(a, 'admin');
            const clinic = id(b.clinic), specialist = id(b.specialist);
            const c = await r.clinic(clinic), s = await r.account(specialist);
            assert(c?.active && s?.role === 'especialista', 'Clínica o especialista inexistente', 404);
            return r.link({
                clinic,
                specialist
            });
        },
        async addSchedule(a, b) {
            role(a, 'especialista');
            const clinic = id(b.clinic), d = date(b.date), v = range(b.start, b.end, b.duration);
            const c = await r.clinic(clinic);
            assert(c?.active, 'Clínica inexistente', 404);
            assert(await r.linked(clinic, a._id), 'Clínica no asignada', 403);
            assert(v.start >= c.start && v.end <= c.end, 'Fuera del horario de clínica');
            assert(instant(d, v.start) > now(), 'Horario debe ser futuro');
            const result = await r.addRange(a._id, d, {
                clinic,
                ...v
            });
            assert(result, 'Horario superpuesto', 409);
            return result;
        },
        async schedules(a, b, q) {
            role(a, 'especialista', 'admin');
            return r.schedules(a.role === 'especialista' ? { specialist: a._id } : {});
        },
        async submitPayment(a, b) {
            approved(a);
            const result = await r.createPayment({
                user: a._id,
                period: period(now()),
                reference: text(b.reference, 'Referencia', 80).toUpperCase(),
                amount: paymentAmount(b.amount),
                proof: paymentProof(b.proof),
                status: 'pendiente'
            });
            delete result.proof;
            return result;
        },
        async payments(a) {
            role(a, 'admin', 'usuario');
            return r.payments(a.role === 'usuario' ? a._id : null);
        },
        async proof(a, b, p) {
            role(a, 'admin');
            const pay = await r.payment(id(p.id));
            assert(pay, 'Pago inexistente', 404);
            return { proof: pay.proof };
        },
        async reviewPayment(a, b, p) {
            role(a, 'admin');
            const result = await r.reviewPayment(id(p.id), decision(b.status), a._id);
            assert(result, 'Pago inexistente o ya revisado', 409);
            return result;
        },
        async available(a, b, q) {
            approved(a);
            const specialist = id(q.specialist), clinic = id(q.clinic), d = date(q.date);
            const c = await r.clinic(clinic);
            assert(c?.active && await r.linked(clinic, specialist), 'Red médica inexistente', 404);
            const schedules = await r.schedules({
                specialist,
                date: d
            });
            const busy = await r.busyAppointments(d, specialist, a._id);
            const current = now();
            return schedules.flatMap(s => s.ranges.filter(v => eq(v.clinic, clinic)).flatMap(v => slots(v).filter(m => instant(d, m) > current && !busy.some(x => x.start < m + v.duration && x.end > m)).map(m => ({
                start: clock(m),
                end: clock(m + v.duration)
            }))));
        },
        async book(a, b) {
            approved(a);
            const d = date(b.date), clinic = id(b.clinic), specialist = id(b.specialist), start = minute(b.start);
            const current = now(), month = period(current);
            assert(await r.covered(a._id, month), 'Cobertura del mes no vigente', 403);
            assert(d.slice(0, 7) === month, 'Solo citas del mes cubierto');
            assert(instant(d, start) > now(), 'Cita debe ser futura');
            const c = await r.clinic(clinic);
            assert(c?.active && await r.linked(clinic, specialist), 'Red médica inexistente', 404);
            const schedules = await r.schedules({
                specialist,
                date: d
            });
            const v = schedules.flatMap(s => s.ranges).find(v => eq(v.clinic, clinic) && slots(v).includes(start));
            assert(v, 'Turno inexistente', 404);
            const end = start + v.duration;
            const result = await r.createAppointment({
                user: a._id,
                specialist,
                clinic,
                date: d,
                start,
                end,
                minutes: minutes(start, end),
                status: 'confirmada'
            });
            delete result.minutes;
            return result;
        },
        async appointments(a) {
            role(a, 'admin', 'usuario', 'especialista');
            return r.appointments(a.role === 'admin' ? {} : a.role === 'usuario' ? { user: a._id } : { specialist: a._id });
        }
    };
}
