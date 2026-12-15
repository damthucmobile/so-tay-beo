import { healthRepository } from '../../repositories/health/healthRepository';
import { ContextFact, ServerRequestContext } from '../../../types';
import { HealthMetricValue } from '@/features/health/types';

export class HealthProvider {
  async provideFacts(context: ServerRequestContext): Promise<ContextFact[]> {
    const [metrics, checkup, mealPlan] = await Promise.all([
      healthRepository.getLatestMetrics(context, 30),
      healthRepository.getLatestCheckup(context),
      healthRepository.getActiveMealPlan(context),
    ]);

    const facts: ContextFact[] = [];

    // 1. Fact Đợt khám sức khỏe
    if (checkup) {
      facts.push({
        id: `fact_health_checkup_${checkup.id}`,
        module: 'health',
        source: 'health_checkups',
        type: 'object',
        value: {
          title: checkup.title,
          checkupDate: checkup.checkupDate,
          hospitalName: checkup.hospitalName,
          doctorName: checkup.doctorName,
          healthClassification: checkup.healthClassification,
          clinicalConclusion: checkup.clinicalConclusion,
        },
      });
    }

    // 2. Fact Chỉ số sinh tồn & Bất thường
    const vitals = metrics.filter((m: HealthMetricValue) => m.category === 'vitals').slice(0, 5);
    const abnormals = metrics.filter(
      (m: HealthMetricValue) => m.status === 'high' || m.status === 'low' || m.status === 'abnormal' || m.status === 'warning'
    );

    facts.push({
      id: 'fact_health_metrics',
      module: 'health',
      source: 'health_metrics',
      type: 'object',
      value: {
        latestVitals: vitals.map((v: HealthMetricValue) => `${v.metricName}: ${v.value} ${v.unit || ''}`),
        abnormals: abnormals.map((a: HealthMetricValue) => `${a.metricName}: ${a.value} ${a.unit || ''} (Cảnh báo: ${a.status})`),
      },
    });

    // 3. Fact Thực đơn dinh dưỡng hôm nay
    if (mealPlan && mealPlan.days && mealPlan.days.length > 0) {
      const now = new Date();
      const jsDay = now.getDay();
      const targetDayOfWeek = jsDay === 0 ? 7 : jsDay;

      const todayDay = mealPlan.days.find((d: any) => d.dayOfWeek === targetDayOfWeek) || mealPlan.days[0];
      facts.push({
        id: 'fact_health_meal_plan_today',
        module: 'health',
        source: 'meal_plans',
        type: 'object',
        value: {
          planTitle: mealPlan.title,
          dayName: todayDay.dayName,
          targetCalories: mealPlan.targetCalories,
          breakfast: (todayDay.breakfast || []).map((m: any) => `${m.name} (${m.portion || ''})`),
          lunch: (todayDay.lunch || []).map((m: any) => `${m.name} (${m.portion || ''})`),
          dinner: (todayDay.dinner || []).map((m: any) => `${m.name} (${m.portion || ''})`),
        },
      });
    }

    return facts;
  }
}

export const healthProvider = new HealthProvider();
