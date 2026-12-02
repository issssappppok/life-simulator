// Engine re-exports plus small UI helpers.
export * from '../engine';
import { Core } from '../engine';
export const LIFE_STAGE_LABEL_SAFE = (age: number) => Core.LIFE_STAGE_LABEL[Core.lifeStage(age)];
