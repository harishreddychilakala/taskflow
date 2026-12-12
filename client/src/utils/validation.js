export function validateRegistration({ name, email, password }) {
  const errors = {};
  if (!name || name.trim().length < 2) {
    errors.name = 'Name must be at least 2 characters';
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    errors.email = 'Please enter a valid email address';
  }
  if (!password || password.length < 8) {
    errors.password = 'Password must be at least 8 characters';
  } else if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
    errors.password = 'Password needs uppercase, lowercase, and a number';
  }
  return errors;
}

export function validateLogin({ email, password }) {
  const errors = {};
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    errors.email = 'Please enter a valid email address';
  }
  if (!password) {
    errors.password = 'Password is required';
  }
  return errors;
}

export function validateProject({ name, key, isEditing }) {
  const errors = {};
  if (!name || name.trim().length < 2) {
    errors.name = 'Project name must be at least 2 characters';
  }
  if (!isEditing) {
    const cleanKey = (key || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{2,8}$/.test(cleanKey)) {
      errors.key = 'Key must be 2–8 uppercase letters or numbers';
    }
  }
  return errors;
}

export function validateTask({ title }) {
  const errors = {};
  if (!title || title.trim().length < 2) {
    errors.title = 'Task title must be at least 2 characters';
  }
  return errors;
}

export function validateIssue({ title, description, status, resolutionNotes, isEditing }) {
  const errors = {};
  if (!title || title.trim().length < 2) {
    errors.title = 'Issue title must be at least 2 characters';
  }
  if (!description || description.trim().length < 2) {
    errors.description = 'Description is required (min 2 characters)';
  }
  if (isEditing && ['resolved', 'closed'].includes(status) && !resolutionNotes?.trim()) {
    errors.resolutionNotes = 'Resolution notes are required when resolving or closing an issue';
  }
  return errors;
}
