export const bearer = req => req.get('authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];

export const requireAuth = auth => async (req, res, next) => {
    try {
        req.token = bearer(req);
        req.actor = await auth.authenticate(req.token);
        next();
    }
    catch (e) {
        next(e);
    }
};

export function errors(err, req, res, next) {
    if (err.code === 11000)
        return res.status(409).json({ error: 'Registro duplicado o turno ocupado' });
    if (err.type === 'entity.too.large')
        return res.status(413).json({ error: 'Solicitud demasiado grande' });
    if (err.type === 'entity.parse.failed')
        return res.status(400).json({ error: 'JSON inválido' });
    const status = err.status || 500;
    if (status === 500)
        console.error(err.message);
    res.status(status).json({ error: status === 500 ? 'Error interno' : err.message });
}
