import { activePlan } from '../../data/actions'
import { loadPlan } from '../../data/loadPlan'
import { storage, useWatch } from '../../ui/storage'

const loadActive = async () => {
  const plan = await activePlan(storage)
  return plan && loadPlan(storage, plan.id)
}

/** Die gerade geöffnete Woche mit Einkaufsliste und Hinweisen. */
export const usePlanView = () => useWatch(loadActive)
