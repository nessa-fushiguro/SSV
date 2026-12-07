import test from 'node:test';
import assert from 'node:assert/strict';
import { range, slots, minutes, date, verify, period, paymentProof, paymentAmount } from '../src/domain/rules.js';
import { auth } from '../src/application/use-cases/auth.js';
import { operations } from '../src/application/use-cases/operations.js';

const user = {
    _id: '111111111111111111111111',
    role: 'usuario',
    status: 'aprobado'
}, admin = { role: 'admin' }, specialist = {
    _id: '222222222222222222222222',
    role: 'especialista'
}, clinic = '333333333333333333333333';
test('CU01: registro pendiente y contraseña protegida', async () => {
    const a = auth({ createAccount: async (x) => x });
    const u = await a.register({
        name: 'Prueba',
        cedula: '1234567890',
        email: 'A@ssv.test',
        password: 'Prueba123'
    });
    assert.equal(u.status, 'pendiente');
    assert.equal(u.email, 'a@ssv.test');
    assert.ok(await verify('Prueba123', u.passwordHash));
    assert.ok(!await verify('incorrecta', u.passwordHash));
    assert.ok(!await verify('Prueba123', 'hash-incompleto'));
});
test('CU01: cédula inválida y aprobación no autorizada', async () => {
    await assert.rejects(auth({}).register({ cedula: '12' }), { status: 400 });
    await assert.rejects(operations({}).reviewUser(user, { status: 'aprobado' }, { id: user._id }), { status: 403 });
});
test('CU02: registro y asignación de red', async () => {
    const o = operations({
        createClinic: async (x) => x,
        clinic: async () => ({ active: true }),
        account: async () => specialist,
        link: async (x) => x
    });
    assert.equal((await o.createClinic(admin, {
        name: 'Clínica',
        address: 'Centro',
        start: '08:00',
        end: '17:00'
    })).start, 480);
    assert.equal((await o.link(admin, {
        clinic,
        specialist: specialist._id
    })).clinic, clinic);
    await assert.rejects(o.createClinic(user, {}), { status: 403 });
});
test('CU03: intervalos, turnos y fechas', () => {
    assert.deepEqual(slots(range('08:00', '09:00', 20)), [480, 500, 520]);
    assert.throws(() => range('09:00', '08:00', 20));
    assert.throws(() => date('2026-02-30'));
    assert.equal(minutes(480, 500).length, 20);
});
test('CU03: horario ajeno y superpuesto', async () => {
    const d = '2099-01-01', b = {
        clinic,
        date: d,
        start: '08:00',
        end: '09:00',
        duration: 20
    };
    await assert.rejects(operations({
        clinic: async () => ({
            active: true,
            start: 480,
            end: 600
        }),
        linked: async () => false
    }).addSchedule(specialist, b), { status: 403 });
    await assert.rejects(operations({
        clinic: async () => ({
            active: true,
            start: 480,
            end: 600
        }),
        linked: async () => true,
        addRange: async () => null
    }).addSchedule(specialist, b), { status: 409 });
});
test('CU04: pago pendiente y prohibición de verificar por usuario', async () => {
    const o = operations({ createPayment: async (x) => x });
    const p = await o.submitPayment(user, {
        amount: 25,
        reference: 'a1',
        proof: 'data:application/pdf;base64,QQ=='
    });
    assert.equal(p.status, 'pendiente');
    assert.equal(p.proof, undefined);
    await assert.rejects(o.reviewPayment(user, {}, {}), { status: 403 });
    await assert.rejects(o.submitPayment({
        ...user,
        status: 'pendiente'
    }, {}), { status: 403 });
});
test('CU05: sin cobertura no puede reservar', async () => {
    await assert.rejects(operations({ covered: async () => false }).book(user, {
        date: period() + '-01',
        clinic,
        specialist: specialist._id,
        start: '09:00'
    }), { status: 403 });
});
test('CU03: horario válido queda guardado', async () => {
    const o = operations({
        clinic: async () => ({
            active: true,
            start: 480,
            end: 600
        }),
        linked: async () => true,
        addRange: async (s, d, r) => ({
            specialist: s,
            date: d,
            ranges: [r]
        })
    });
    const result = await o.addSchedule(specialist, {
        clinic,
        date: '2099-01-01',
        start: '08:00',
        end: '09:00',
        duration: 20
    });
    assert.equal(result.ranges[0].duration, 20);
});
test('CU05: turno disponible se guarda con intervalo de exclusión', async () => {
    const start = 23 * 60 + 54;
    let now = new Date('2026-02-01T04:50:00Z');
    let stored;
    const o = operations({
        covered: async () => true,
        clinic: async () => ({ active: true }),
        linked: async () => true,
        schedules: async () => [{ ranges: [{
                        clinic,
                        start,
                        end: start + 5,
                        duration: 5
                    }] }],
        createAppointment: async (x) => {
            stored = { ...x };
            return { ...x };
        }
    }, () => now);
    const booking = {
        clinic,
        specialist: specialist._id,
        date: '2026-01-31',
        start: '23:54'
    };
    const result = await o.book(user, booking);
    assert.equal(result.status, 'confirmada');
    assert.equal(stored.minutes.length, 5);
    assert.equal(result.minutes, undefined);
    now = new Date('2026-02-01T05:00:00Z');
    await assert.rejects(o.book(user, booking), { status: 400, message: 'Solo citas del mes cubierto' });
});

test('CU04: se valida el tamaño del archivo decodificado y los centavos', () => {
    const proof = n => `data:image/png;base64,${Buffer.alloc(n).toString('base64')}`;
    assert.equal(paymentProof(proof(1000000)), proof(1000000));
    assert.throws(() => paymentProof(proof(1000001)), { status: 400 });
    for (const data of ['Q', 'Q===', 'QR=='])
        assert.throws(() => paymentProof(`data:application/pdf;base64,${data}`), { status: 400 });
    assert.equal(paymentAmount(0.01), 0.01);
    for (const value of [1e-10, 0, 0.015, Infinity, '25'])
        assert.throws(() => paymentAmount(value), { status: 400 });
});
