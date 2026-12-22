/**
 * middleware/validate.js
 * ---------------------------------------------------------------------------
 * Joi-based request validation middleware.
 *
 * Usage:
 *   router.post('/', validate(createQuestionSchema, 'body'), handler);
 *   router.get('/', validate(listQuerySchema, 'query'), handler);
 *
 * On failure, throws a 400 ApiError whose message lists every field problem.
 * ---------------------------------------------------------------------------
 */

const ApiError = require('../utils/ApiError');

function validate(schema, source = 'body') {
  return function validateMiddleware(req, _res, next) {
    const { error, value } = schema.validate(req[source], {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
    });

    if (error) {
      const message = error.details.map((d) => d.message).join('; ');
      return next(ApiError.badRequest(message, 'VALIDATION_ERROR'));
    }

    req[source] = value;
    return next();
  };
}

module.exports = validate;
