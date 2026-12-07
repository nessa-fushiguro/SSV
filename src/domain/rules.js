import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const deriveKey = promisify(scrypt);

export class AppError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

export function assert(ok, message, status = 400) {
    if (!ok)
        throw new AppError(status, message);
}

export function text(v, name, max = 150) {
    assert(typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max, `${name} inválido`);
    return v.trim();
}

export function email(v) {
    const e = text(v, 'Correo').toLowerCase();
    assert(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e), 'Correo inválido');
    return e;
}

export function password(v) {
    assert(typeof v === 'string' && v.length >= 8 && v.length <= 128, 'Contraseña: 8 a 128 caracteres');
    return v;
}

export async function hash(v) {
    const salt = randomBytes(16).toString('hex');
    return salt + ':' + (await deriveKey(password(v), salt, 64)).toString('hex');
}

export async function verify(v, stored) {
    if (typeof v !== 'string' || v.length < 8 || v.length > 128 ||
        typeof stored !== 'string' || !/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(stored))
        return false;
    const [salt, key] = stored.split(':');
    return timingSafeEqual(Buffer.from(key, 'hex'), await deriveKey(v, salt, 64));
}

export function id(v) {
    assert(typeof v === 'string' && /^[a-f0-9]{24}$/i.test(v), 'Identificador inválido');
    return v.toLowerCase();
}

export function paymentAmount(v) {
    assert(typeof v === 'number' && v >= 0.01 && v <= 100000, 'Monto inválido');
    const cents = Math.round(v * 100);
    assert(Math.abs(v * 100 - cents) < 1e-7, 'Monto inválido');
    return cents / 100;
}

export function paymentProof(v) {
    const proof = text(v, 'Comprobante', 1400000);
    const encoded = /^data:(?:application\/pdf|image\/(?:png|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/.exec(proof)?.[1];
    assert(encoded && encoded.length % 4 === 0, 'Comprobante debe ser PDF, PNG o JPEG en base64 válido');
    const bytes = Buffer.from(encoded, 'base64');
    assert(bytes.length <= 1000000, 'Archivo máximo 1 MB');
    assert(bytes.length > 0 && bytes.toString('base64') === encoded, 'Comprobante en base64 inválido');
    return proof;
}

export function date(v) {
    assert(typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v), 'Fecha inválida');
    const d = new Date(v + 'T00:00:00Z');
    assert(!isNaN(d) && d.toISOString().slice(0, 10) === v, 'Fecha inválida');
    return v;
}

export function minute(v) {
    assert(typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v), 'Hora inválida');
    return Number(v.slice(0, 2)) * 60 + Number(v.slice(3));
}

export function clock(v) {
    return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
}

export function instant(d, m) {
    return new Date(`${d}T${clock(m)}:00-05:00`);
}

export function period(now = new Date()) {
    return new Date(now.getTime() - 5 * 3600000).toISOString().slice(0, 7);
}

export function range(start, end, duration) {
    const a = minute(start), b = minute(end);
    assert(a < b, 'Intervalo inválido');
    assert(Number.isInteger(duration) && duration >= 5 && duration <= 120 && (b - a) % duration === 0, 'Duración inválida o no divide el horario');
    return {
        start: a,
        end: b,
        duration
    };
}

export function decision(v) {
    assert(['aprobado', 'rechazado'].includes(v), 'Decisión inválida');
    return v;
}

export function slots(r) {
    return Array.from({ length: (r.end - r.start) / r.duration }, (_, i) => r.start + i * r.duration);
}

export function minutes(start, end) {
    return Array.from({ length: end - start }, (_, i) => start + i);
}
