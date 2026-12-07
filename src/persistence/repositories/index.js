import { models as m } from '../models/index.js';

const clean = d => {
    if (!d)
        return null;
    const o = d.toObject ? d.toObject() : d;
    delete o.passwordHash;
    delete o.__v;
    return o;
};

export const repo = {
    async accountByEmail(email) {
        return m.Account.findOne({ email }).select('+passwordHash').lean();
    },

    async account(id) {
        return m.Account.findById(id).lean();
    },

    async createAccount(data) {
        return clean(await m.Account.create(data));
    },

    async accounts(role) {
        return m.Account.find({ role }).lean();
    },

    async reviewAccount(id, status) {
        return m.Account.findOneAndUpdate({
            _id: id,
            role: 'usuario',
            status: 'pendiente'
        }, { $set: { status } }, { new: true }).lean();
    },

    async session(data) {
        await m.Session.create(data);
    },

    async sessionAccount(token) {
        const s = await m.Session.findOne({
            token,
            expires: { $gt: new Date() }
        }).lean();
        return s ? this.account(s.account) : null;
    },

    async deleteSession(token) {
        await m.Session.deleteOne({ token });
    },

    async clinic(id) {
        return m.Clinic.findById(id).lean();
    },

    async clinics() {
        return m.Clinic.find({ active: true }).lean();
    },

    async createClinic(data) {
        return clean(await m.Clinic.create(data));
    },

    async link(data) {
        return clean(await m.Link.create(data));
    },

    async links(clinic) {
        return m.Link.find(clinic ? { clinic } : {}).lean();
    },

    async linked(clinic, specialist) {
        return !!await m.Link.exists({
            clinic,
            specialist
        });
    },

    async addRange(specialist, date, r) {
        try {
            await m.Schedule.updateOne({
                specialist,
                date
            }, { $setOnInsert: {
                    specialist,
                    date,
                    ranges: []
                } }, { upsert: true });
        }
        catch (e) {
            if (e.code !== 11000)
                throw e;
        }
        return m.Schedule.findOneAndUpdate({
            specialist,
            date,
            ranges: { $not: { $elemMatch: {
                        start: { $lt: r.end },
                        end: { $gt: r.start }
                    } } }
        }, { $push: { ranges: r } }, { new: true }).lean();
    },

    async schedules(query) {
        return m.Schedule.find(query).lean();
    },

    async createPayment(data) {
        return clean(await m.Payment.create(data));
    },

    async payments(user) {
        return m.Payment.find(user ? { user } : {}).select('-proof').lean();
    },

    async payment(id) {
        return m.Payment.findById(id).lean();
    },

    async reviewPayment(id, status, reviewedBy) {
        return m.Payment.findOneAndUpdate({
            _id: id,
            status: 'pendiente'
        }, { $set: {
                status,
                reviewedBy
            } }, { new: true }).select('-proof').lean();
    },

    async covered(user, period) {
        return !!await m.Payment.exists({
            user,
            period,
            status: 'aprobado'
        });
    },

    async createAppointment(data) {
        return clean(await m.Appointment.create(data));
    },

    async busyAppointments(date, specialist, user) {
        return m.Appointment.find({ date, $or: [{ specialist }, { user }] })
            .select('start end -_id').lean();
    },

    async appointments(query) {
        return m.Appointment.find(query).select('-minutes').lean();
    }
};
