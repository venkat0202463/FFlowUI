package com.flowtrack.service;

import com.flowtrack.model.Project;
import com.flowtrack.model.Task;
import com.flowtrack.model.Tenant;
import com.flowtrack.model.User;
import com.flowtrack.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class TenantSecurityService {

    @Autowired
    private UserRepository userRepository;

    /**
     * Resolves the currently authenticated User from SecurityContextHolder.
     * Returns null if unauthenticated or user not found.
     */
    public User getCurrentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) {
            return null;
        }
        String email = auth.getName();
        return userRepository.findByEmail(email).orElse(null);
    }

    /**
     * Checks whether two users belong to the same tenant.
     * If both have null tenant (legacy single-tenant users), returns true.
     * If one has a tenant and the other does not, returns false.
     */
    public boolean isSameTenant(User u1, User u2) {
        if (u1 == null || u2 == null) {
            return false;
        }
        Tenant t1 = u1.getTenant();
        Tenant t2 = u2.getTenant();
        if (t1 == null && t2 == null) {
            return true;
        }
        if (t1 == null || t2 == null) {
            return false;
        }
        return t1.getId().equals(t2.getId());
    }

    /**
     * Checks whether the given user has tenant-level access to the project.
     */
    public boolean canAccessProject(User currentUser, Project project) {
        if (currentUser == null || project == null) {
            return false;
        }
        if (project.getCreatedBy() != null) {
            return isSameTenant(currentUser, project.getCreatedBy());
        }
        // Fallback: if createdBy is somehow null, check teamMembers
        if (project.getTeamMembers() != null) {
            for (User member : project.getTeamMembers()) {
                if (isSameTenant(currentUser, member)) {
                    return true;
                }
            }
        }
        return false;
    }

    /**
     * Throws 403 Forbidden if the current user's tenant does not own the project.
     */
    public void verifyProjectAccess(Project project) {
        User currentUser = getCurrentUser();
        if (currentUser == null) {
            return; // Handled by Spring Security if unauthenticated
        }
        if (!canAccessProject(currentUser, project)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied: resource belongs to another tenant");
        }
    }

    /**
     * Checks whether the current user's tenant has access to the given task.
     */
    public boolean canAccessTask(User currentUser, Task task) {
        if (currentUser == null || task == null) {
            return false;
        }
        if (task.getProject() != null) {
            return canAccessProject(currentUser, task.getProject());
        }
        if (task.getReporter() != null) {
            return isSameTenant(currentUser, task.getReporter());
        }
        if (task.getAssignee() != null) {
            return isSameTenant(currentUser, task.getAssignee());
        }
        return false;
    }

    /**
     * Throws 403 Forbidden if the current user's tenant does not own the task.
     */
    public void verifyTaskAccess(Task task) {
        User currentUser = getCurrentUser();
        if (currentUser == null) {
            return;
        }
        if (!canAccessTask(currentUser, task)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied: task belongs to another tenant");
        }
    }
}
