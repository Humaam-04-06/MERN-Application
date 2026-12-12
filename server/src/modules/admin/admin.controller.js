export function createAdminController(adminService) {
  return {
    dashboard: async (_req, res, next) => {
      try {
        const stats = await adminService.getDashboardStats();
        res.status(200).json(stats);
      } catch (err) {
        next(err);
      }
    },

    listUsers: async (req, res, next) => {
      try {
        const result = await adminService.listUsers(req.validated.query);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    getUserById: async (req, res, next) => {
      try {
        const detail = await adminService.getUserById(req.validated.params.id);
        res.status(200).json(detail);
      } catch (err) {
        next(err);
      }
    },

    updateUserStatus: async (req, res, next) => {
      try {
        const user = await adminService.updateUserStatus(
          req.user.id,
          req.validated.params.id,
          req.body
        );
        res.status(200).json({ user });
      } catch (err) {
        next(err);
      }
    },

    deleteUser: async (req, res, next) => {
      try {
        await adminService.deleteUser(req.user.id, req.validated.params.id);
        res.status(200).json({ message: 'User deleted successfully' });
      } catch (err) {
        next(err);
      }
    },
  };
}
