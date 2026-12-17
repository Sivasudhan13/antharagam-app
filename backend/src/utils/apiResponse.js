/**
 * Uniform API response helpers.
 *
 * success(res, data, message, statusCode)
 * error(res, message, statusCode, errors)
 * paginated(res, data, page, limit, total)
 */

const success = (res, data = {}, message = 'Success', statusCode = 200) =>
  res.status(statusCode).json({ success: true, message, data });

const error = (res, message = 'Server Error', statusCode = 500, errors = null) => {
  const body = { success: false, message };
  if (errors) body.errors = errors;
  return res.status(statusCode).json(body);
};

const paginated = (res, data, page, limit, total) =>
  res.status(200).json({
    success: true,
    data,
    pagination: {
      page:       Number(page),
      limit:      Number(limit),
      total,
      totalPages: Math.ceil(total / limit),
    },
  });

module.exports = { success, error, paginated };
