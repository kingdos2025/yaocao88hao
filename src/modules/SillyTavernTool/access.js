/** 可使用内部管理台的账号角色（后端 /api/v1/admin/* 会再次校验） */
export const ADMIN_ROLES = ['admin', 'super_admin']

/** 仅超级管理员可用的高敏功能（如对话调试器） */
export const SUPER_ADMIN_ROLES = ['super_admin']

export function isAdminUser(user) {
  return Boolean(user && ADMIN_ROLES.includes(user.role))
}

export function isSuperAdminUser(user) {
  return Boolean(user && SUPER_ADMIN_ROLES.includes(user.role))
}
