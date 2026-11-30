import {
  IDLE_ACTIONS,
  IDLE_DIRECTOR_RULES,
  type IdleActionSpec,
} from '@shared/config';
import type { IdleActionId, IdleBaristaPhase } from '@shared/types';

/** Current idle animation step, consumed by the barista drawing code. Mutated in place every frame. */
export interface IdleFrame {
  phase: IdleBaristaPhase;
  phaseElapsed: number;
  phaseDuration: number;
  /** Random seed fixed for the current step (dream bubble picture order). */
  dreamSeed: number;
  /** Idle action the step belongs to; null during the "standing ready" pause. */
  actionId: IdleActionId | null;
}

function findAction(id: IdleActionId): IdleActionSpec {
  return IDLE_ACTIONS.find((a) => a.id === id) ?? IDLE_ACTIONS[0];
}

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/**
 * Controlled-random idle director: plays one action at a time (weighted pick, never the same action twice in a row,
 * per-action cooldowns), with a short "standing ready" pause between actions. The sleep sequence keeps its
 * yawn → doze → startled-wake order and skips the pause right after waking.
 */
export class IdleDirector {
  public readonly frame: IdleFrame = {
    phase: IDLE_DIRECTOR_RULES.STAND_PHASE,
    phaseElapsed: 0,
    phaseDuration: IDLE_DIRECTOR_RULES.STAND_MIN_SEC,
    dreamSeed: 0,
    actionId: null,
  };

  private currentAction: IdleActionSpec | null = null;
  private stepIndex = 0;
  private lastActionId: IdleActionId | null = null;
  /** Actions played since each action was last picked (drives cooldowns). */
  private readonly actionsSincePick = new Map<IdleActionId, number>();

  constructor() {
    this.reset();
  }

  /** Restart idle (the last customer just left): cooldowns start over and the opening action plays first. */
  public reset(): void {
    this.actionsSincePick.clear();
    for (const action of IDLE_ACTIONS) {
      // Cooldown actions (sleep) must wait their full cooldown from the start of idle
      this.actionsSincePick.set(action.id, action.cooldownActions ? 0 : Number.MAX_SAFE_INTEGER);
    }
    this.lastActionId = null;
    this.startAction(IDLE_DIRECTOR_RULES.OPENING_ACTION_ID);
  }

  /** Jump straight into an action (admin tests); optionally at a later step / offset. */
  public startAction(id: IdleActionId, stepIndex = 0, offsetSec = 0): void {
    const action = findAction(id);
    for (const [key, count] of this.actionsSincePick) {
      this.actionsSincePick.set(key, count + 1);
    }
    this.actionsSincePick.set(action.id, 0);
    this.lastActionId = action.id;
    this.currentAction = action;
    this.stepIndex = Math.min(stepIndex, action.steps.length - 1);
    this.enterStep(offsetSec);
  }

  public forceSleep(): void {
    this.startAction(
      'sleep_sequence',
      IDLE_DIRECTOR_RULES.FORCE_SLEEP_STEP_INDEX,
      IDLE_DIRECTOR_RULES.FORCE_SLEEP_OFFSET_SEC
    );
  }

  public advance(dtSec: number): void {
    this.frame.phaseElapsed += dtSec;
    // Loop in case a long frame spans several short steps
    while (this.frame.phaseElapsed >= this.frame.phaseDuration) {
      const overflow = this.frame.phaseElapsed - this.frame.phaseDuration;
      this.finishStep(overflow);
    }
  }

  private finishStep(overflowSec: number): void {
    const action = this.currentAction;
    if (action && this.stepIndex + 1 < action.steps.length) {
      this.stepIndex += 1;
      this.enterStep(overflowSec);
      return;
    }
    if (action && !action.skipStandAfter) {
      this.enterStand(overflowSec);
      return;
    }
    this.startAction(this.pickNextAction(), 0, overflowSec);
  }

  private enterStep(offsetSec: number): void {
    const action = this.currentAction ?? findAction(IDLE_DIRECTOR_RULES.OPENING_ACTION_ID);
    const step = action.steps[this.stepIndex];
    this.frame.phase = step.phase;
    this.frame.phaseDuration = step.durationSec;
    this.frame.phaseElapsed = offsetSec;
    this.frame.dreamSeed = Math.random();
    this.frame.actionId = action.id;
  }

  private enterStand(offsetSec: number): void {
    this.currentAction = null;
    this.frame.phase = IDLE_DIRECTOR_RULES.STAND_PHASE;
    this.frame.phaseDuration = randomBetween(IDLE_DIRECTOR_RULES.STAND_MIN_SEC, IDLE_DIRECTOR_RULES.STAND_MAX_SEC);
    this.frame.phaseElapsed = offsetSec;
    this.frame.actionId = null;
  }

  private pickNextAction(): IdleActionId {
    let totalWeight = 0;
    for (const action of IDLE_ACTIONS) {
      if (this.isEligible(action)) totalWeight += action.weight;
    }
    let roll = Math.random() * totalWeight;
    for (const action of IDLE_ACTIONS) {
      if (!this.isEligible(action)) continue;
      roll -= action.weight;
      if (roll <= 0) return action.id;
    }
    // Fallback (all filtered): any action other than the last one
    return IDLE_ACTIONS.find((a) => a.id !== this.lastActionId)?.id ?? IDLE_ACTIONS[0].id;
  }

  private isEligible(action: IdleActionSpec): boolean {
    if (action.id === this.lastActionId) return false;
    const since = this.actionsSincePick.get(action.id) ?? Number.MAX_SAFE_INTEGER;
    return since >= (action.cooldownActions ?? 0);
  }
}

/** Dream bubble picture for the k-th bubble of a step: random per step, never the same picture twice in a row. */
export function resolveDreamPictureIndex(seed: number, bubbleIndex: number, pictureCount: number): number {
  let picture = Math.floor(seed * pictureCount) % pictureCount;
  let state = Math.floor(seed * 2147483647) || 1;
  for (let k = 0; k < bubbleIndex; k += 1) {
    state = (state * 48271) % 2147483647;
    picture = (picture + 1 + (state % (pictureCount - 1))) % pictureCount;
  }
  return picture;
}
