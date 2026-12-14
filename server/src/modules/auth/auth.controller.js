/**
 * Express controller handlers for authentication, verification, MFA, OAuth, and password recovery.
 */
export function createAuthController(authService, oauthService) {
  return {
    register: async (req, res, next) => {
      try {
        const user = await authService.register(req.body);
        res.status(201).json({
          message: 'Registration successful. Please check your email to verify your account.',
          user,
        });
      } catch (err) {
        next(err);
      }
    },

    verifyEmail: async (req, res, next) => {
      try {
        await authService.verifyEmail(req.validated.query.token);
        res.status(200).json({ message: 'Email verified successfully' });
      } catch (err) {
        next(err);
      }
    },

    resendVerification: async (req, res, next) => {
      try {
        await authService.resendVerification(req.body.email);
        res.status(200).json({
          message: 'If an unverified account exists, a verification link has been sent',
        });
      } catch (err) {
        next(err);
      }
    },

    login: async (req, res, next) => {
      try {
        const result = await authService.login(req.body, res);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    verifyMfa: async (req, res, next) => {
      try {
        const user = await authService.verifyMfa(req, res, req.body.code);
        res.status(200).json({ user });
      } catch (err) {
        next(err);
      }
    },

    setupTotp: async (req, res, next) => {
      try {
        const data = await authService.setupTotp(req.user.id);
        res.status(200).json(data);
      } catch (err) {
        next(err);
      }
    },

    confirmTotp: async (req, res, next) => {
      try {
        const data = await authService.confirmTotp(req.user.id, req.body.code);
        res.status(200).json(data);
      } catch (err) {
        next(err);
      }
    },

    logout: async (req, res, next) => {
      try {
        await authService.logout(req, res);
        res.status(200).json({ message: 'Logged out successfully' });
      } catch (err) {
        next(err);
      }
    },

    me: (req, res) => {
      res.status(200).json({ user: req.user });
    },

    session: (req, res) => {
      res.status(200).json({
        authenticated: Boolean(req.user),
        user: req.user || null,
        oauthProviders: oauthService?.getProviderStatus() || {
          google: false,
          github: false,
        },
      });
    },

    startOAuth: async (req, res, next) => {
      try {
        await oauthService.startOAuth(req.params.provider, req, res);
      } catch (err) {
        next(err);
      }
    },

    oauthCallback: async (req, res, next) => {
      try {
        await oauthService.handleCallback(req.params.provider, req, res);
      } catch (err) {
        next(err);
      }
    },

    forgotPassword: async (req, res, next) => {
      try {
        await authService.forgotPassword(req.body.email);
        res.status(200).json({
          message:
            'If an account with that email exists, a password reset link has been sent',
        });
      } catch (err) {
        next(err);
      }
    },

    resetPassword: async (req, res, next) => {
      try {
        await authService.resetPassword(req.body.token, req.body.password, res);
        res.status(200).json({ message: 'Password reset successfully' });
      } catch (err) {
        next(err);
      }
    },
  };
}
