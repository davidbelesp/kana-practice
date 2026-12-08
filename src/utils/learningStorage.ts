let owner: string | null = null;

export const getLearningOwner = () => owner;

export const setLearningOwner = (userId: string | null) => {
  owner = userId;
};

export const learningKey = (key: string, userId = owner) =>
  userId === null ? key : `kana-learning:v1:${userId}:${key}`;

export const readLearningValue = (key: string, userId = owner) =>
  typeof window === "undefined" ? null : window.localStorage.getItem(learningKey(key, userId));

export const writeLearningValue = (key: string, value: string) =>
  window.localStorage.setItem(learningKey(key), value);

export const removeLearningValue = (key: string) =>
  window.localStorage.removeItem(learningKey(key));
