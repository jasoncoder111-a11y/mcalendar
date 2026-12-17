// /api/v1/schedules, /api/v1/occurrences (FR-04~FR-12, FR-18, FR-19). 인증은 상위 라우터가 적용한다
import { Router } from 'express';
import {
  parseOccurrenceDate, parseOccurrenceQuery, parseScheduleId, parseScheduleListQuery, validateMoveInput, validateScheduleInput,
} from './schedule.validator.js';

const handler = (fn) => (req, res, next) => fn(req, res).catch(next);
const confirmOf = (req) => ({ confirmRecurrence: req.query.confirmRecurrence === 'true' }); // Q-03, U-09 (제안)

export function createScheduleRouter(scheduleService) {
  const router = Router();

  router.get('/', handler(async (req, res) => {
    res.json(await scheduleService.list(req.user.id, parseScheduleListQuery(req.query)));
  }));
  router.post('/', handler(async (req, res) => {
    res.status(201).json(await scheduleService.create(req.user.id, validateScheduleInput(req.body)));
  }));
  router.get('/:scheduleId', handler(async (req, res) => {
    res.json(await scheduleService.get(req.user.id, parseScheduleId(req.params.scheduleId)));
  }));
  router.put('/:scheduleId', handler(async (req, res) => {
    res.json(await scheduleService.update(req.user.id, parseScheduleId(req.params.scheduleId),
      validateScheduleInput(req.body), confirmOf(req)));
  }));
  router.delete('/:scheduleId', handler(async (req, res) => {
    await scheduleService.remove(req.user.id, parseScheduleId(req.params.scheduleId), confirmOf(req));
    res.status(204).end();
  }));

  // BE-14 완료 처리 (FR-06의 2~3번)
  router.put('/:scheduleId/completion', handler(async (req, res) => {
    res.json(await scheduleService.complete(req.user.id, parseScheduleId(req.params.scheduleId)));
  }));
  router.delete('/:scheduleId/completion', handler(async (req, res) => {
    res.json(await scheduleService.uncomplete(req.user.id, parseScheduleId(req.params.scheduleId)));
  }));
  router.put('/:scheduleId/occurrences/:occurrenceStartDate/completion', handler(async (req, res) => {
    const id = parseScheduleId(req.params.scheduleId);
    res.json(await scheduleService.completeOccurrence(req.user.id, id, parseOccurrenceDate(req.params.occurrenceStartDate)));
  }));
  router.delete('/:scheduleId/occurrences/:occurrenceStartDate/completion', handler(async (req, res) => {
    const id = parseScheduleId(req.params.scheduleId);
    res.json(await scheduleService.uncompleteOccurrence(req.user.id, id, parseOccurrenceDate(req.params.occurrenceStartDate)));
  }));

  // BE-19 드래그 이동 (FR-12)
  router.post('/:scheduleId/move', handler(async (req, res) => {
    res.json(await scheduleService.move(req.user.id, parseScheduleId(req.params.scheduleId),
      validateMoveInput(req.body), confirmOf(req)));
  }));
  return router;
}

// BE-18 캘린더 회차 조회 (FR-09, VR-10)
export function createOccurrenceRouter(scheduleService) {
  const router = Router();
  router.get('/', handler(async (req, res) => {
    res.json(await scheduleService.listOccurrences(req.user.id, parseOccurrenceQuery(req.query)));
  }));
  return router;
}
