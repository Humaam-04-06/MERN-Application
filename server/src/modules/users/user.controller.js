export function createUserController(userService) {
  return {
    getProfile: (req, res) => {
      res.status(200).json({ user: req.user });
    },

    updateProfile: async (req, res, next) => {
      try {
        const user = await userService.updateProfile(req.user.id, req.body);
        res.status(200).json({ user });
      } catch (err) {
        next(err);
      }
    },

    changePassword: async (req, res, next) => {
      try {
        await userService.changePassword(req.user.id, req.body, res);
        res.status(200).json({ message: 'Password updated successfully' });
      } catch (err) {
        next(err);
      }
    },

    updateMfa: async (req, res, next) => {
      try {
        const user = await userService.updateMfa(req.user.id, req.body, res);
        res.status(200).json({ user });
      } catch (err) {
        next(err);
      }
    },
  };
}
