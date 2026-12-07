import mongoose from 'mongoose';
const { Schema } = mongoose;

const O = Schema.Types.ObjectId;

const schema = (fields) => new Schema(fields, {
    timestamps: true,
    versionKey: false
});

const account = schema({
    email: {
        type: String,
        unique: true,
        required: true
    },
    passwordHash: {
        type: String,
        required: true,
        select: false
    },
    name: String,
    cedula: String,
    role: {
        type: String,
        enum: ['admin', 'especialista', 'usuario']
    },
    status: {
        type: String,
        enum: ['pendiente', 'aprobado', 'rechazado']
    },
    specialty: String
});
account.index({ cedula: 1 }, {
    unique: true,
    partialFilterExpression: { cedula: { $type: 'string' } }
});

const clinic = schema({
    name: String,
    address: String,
    start: Number,
    end: Number,
    active: {
        type: Boolean,
        default: true
    }
});

const link = schema({
    clinic: O,
    specialist: O
});
link.index({
    clinic: 1,
    specialist: 1
}, { unique: true });

const schedule = schema({
    specialist: O,
    date: String,
    ranges: [{
            _id: false,
            clinic: O,
            start: Number,
            end: Number,
            duration: Number
        }]
});
schedule.index({
    specialist: 1,
    date: 1
}, { unique: true });

const payment = schema({
    user: O,
    period: String,
    reference: {
        type: String,
        unique: true
    },
    amount: Number,
    proof: String,
    status: String,
    reviewedBy: O
});
// Solo un pago aprobado por afiliado y mes; se permiten nuevos intentos rechazados.
payment.index({
    user: 1,
    period: 1
}, {
    unique: true,
    partialFilterExpression: { status: 'aprobado' }
});

const appointment = schema({
    user: O,
    specialist: O,
    clinic: O,
    date: String,
    start: Number,
    end: Number,
    minutes: [Number],
    status: String
});
appointment.index({
    specialist: 1,
    date: 1,
    minutes: 1
}, { unique: true });
appointment.index({
    user: 1,
    date: 1,
    minutes: 1
}, { unique: true });

const session = schema({
    token: {
        type: String,
        unique: true
    },
    account: O,
    expires: {
        type: Date,
        index: { expireAfterSeconds: 0 }
    }
});

export const models = Object.fromEntries(Object.entries({
    Account: account,
    Clinic: clinic,
    Link: link,
    Schedule: schedule,
    Payment: payment,
    Appointment: appointment,
    Session: session
}).map(([n, s]) => [n, mongoose.model(n, s)]));
