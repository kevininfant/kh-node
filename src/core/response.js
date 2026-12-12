function success(
    res,
    data = null,
    message = 'Success',
    code = 200,
    meta = null,
) {
    return res.status(code).json({
        success: true,
        message,
        data,
        ...(meta !== null && { meta }),
    });
}

function error(
    res,
    message = 'Internal Server Error',
    code = 500,
    errors = null,
) {
    return res.status(code).json({
        success: false,
        message,
        data: null,
        errors: errors ?? [],
    });
}

module.exports = { success, error };
