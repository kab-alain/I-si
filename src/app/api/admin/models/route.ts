import { NextResponse } from 'next/server';
import { authorize } from '@/lib/auth/session';
import {
  saveMlModelRegistry,
  setActiveMlModel,
  toPublicMlRegistrySummary,
} from '@/lib/db/models-db';
import { runLiveMultiModelRetrain } from '@/lib/ml/retrain-pipeline';
import { ML_MODEL_LABELS, type MlModelFamily } from '@/lib/ml/models';
import { saveAuditLog } from '@/lib/audit';

const VALID_FAMILIES = new Set<MlModelFamily>(['ridge', 'gbdt', 'random_forest']);

export async function POST(request: Request) {
  try {
    const access = await authorize(request, ['admin']);
    if (access.error) return access.error;

    const body = await request.json().catch(() => null);
    const action = typeof body?.action === 'string' ? body.action : '';

    if (action === 'set_active') {
      const family = body?.modelFamily as MlModelFamily;
      if (!VALID_FAMILIES.has(family)) {
        return NextResponse.json(
          { error: 'modelFamily must be ridge, gbdt, or random_forest' },
          { status: 400 }
        );
      }
      const updated = await setActiveMlModel(family, {
        id: access.user.id,
        email: access.user.email,
      });

      await saveAuditLog('ml_model_activated', {
        user: access.user.email,
        activeModel: family,
        details: `Administrator switched active prediction model to ${ML_MODEL_LABELS[family]}.`,
        time: new Date().toISOString(),
      });

      return NextResponse.json({
        registry: toPublicMlRegistrySummary(updated),
        message: `Active prediction model switched to ${ML_MODEL_LABELS[family]}`,
      });
    }

    if (action === 'retrain') {
      const trained = await runLiveMultiModelRetrain({
        trainedBy: access.user.email,
      });
      await saveMlModelRegistry(trained, {
        id: access.user.id,
        email: access.user.email,
      });

      await saveAuditLog('ml_model_retrained', {
        user: access.user.email,
        version: trained.version,
        activeModel: trained.activeModel,
        stations: trained.stationsEvaluated.length,
        floodTrainSamples: trained.flood7d.trainSamples,
        floodTestSamples: trained.flood7d.testSamples,
        details: `Administrator retrained Ridge, GBDT, and Random Forest across ${trained.stationsEvaluated.length} Rwanda districts (version ${trained.version}, best flood RMSE: ${trained.flood7d.bestByRmse}).`,
        time: new Date().toISOString(),
      });

      return NextResponse.json({
        registry: toPublicMlRegistrySummary(trained),
        message: `Retrained all 3 models across ${trained.stationsEvaluated.length} Rwanda districts`,
      });
    }

    return NextResponse.json({ error: 'Unsupported model action' }, { status: 400 });
  } catch (error) {
    console.error('[API Admin Models POST]', error);
    return NextResponse.json(
      { error: 'Model operation failed. Check upstream climate archive connectivity.' },
      { status: 500 }
    );
  }
}
