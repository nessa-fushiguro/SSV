export const controller = (fn, status = 200) => async (req, res, next) => {
    try {
        const result = await fn(req.actor, req.body || {}, req.params, req.query, req);
        res.status(status).json(result ?? { ok: true });
    }
    catch (e) {
        next(e);
    }
};
