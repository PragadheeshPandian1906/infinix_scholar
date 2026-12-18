import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, EmptyState, ErrorBanner, LoadingState, ScreenContainer, StatusBadge } from '../../components/ui';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';
import { apiRequest } from '../../services/api';
import { ReadinessResult, SegmentResult } from '../../types';

export default function StudentIntelligenceScreen() {
  const [tab, setTab] = useState<'readiness' | 'segmentation'>('readiness');
  const [readiness, setReadiness] = useState<ReadinessResult[]>([]);
  const [segments, setSegments] = useState<SegmentResult[]>([]);
  const [search, setSearch] = useState('');
  const [segmentFilter, setSegmentFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string|null>(null);
  const [expanded, setExpanded] = useState<string|null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [readinessData, segmentData] = await Promise.all([
        apiRequest<ReadinessResult[]>('/api/admin/intelligence/readiness'),
        apiRequest<SegmentResult[]>('/api/admin/intelligence/segmentation'),
      ]);
      setReadiness(readinessData); setSegments(segmentData);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load student intelligence'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filteredReadiness = readiness.filter((item) =>
    `${item.student_name} ${item.scholarship_name} ${item.application_id}`.toLowerCase().includes(search.toLowerCase()));
  const segmentNames = ['All','High Academic Performers','Financially Needy Students','Achievement-Oriented Students','Academically Improving Students','Balanced Students','Unclassified'];
  const filteredSegments = segments.filter((item) =>
    (segmentFilter === 'All' || item.primary_segment === segmentFilter) &&
    `${item.student_name} ${item.student_id} ${item.matching_segments.join(' ')}`.toLowerCase().includes(search.toLowerCase()));
  const counts: Record<string, number> = {};
  segments.forEach((item) => { counts[item.primary_segment] = (counts[item.primary_segment] ?? 0) + 1; });

  return (
    <ScreenContainer title="Student Intelligence" subtitle="Deterministic rule-based assessments" rightAction={
      <Pressable onPress={load} accessibilityLabel="Refresh" style={styles.refresh}><Ionicons name="refresh" size={20} color={Colors.primary}/></Pressable>
    }>
      <ErrorBanner message={error}/>
      <Card>
        <View style={styles.tabs}>
          <Pressable style={[styles.tab,tab==='readiness'&&styles.tabActive]} onPress={()=>setTab('readiness')}><Text style={[styles.tabText,tab==='readiness'&&styles.tabTextActive]}>Application Readiness</Text></Pressable>
          <Pressable style={[styles.tab,tab==='segmentation'&&styles.tabActive]} onPress={()=>setTab('segmentation')}><Text style={[styles.tabText,tab==='segmentation'&&styles.tabTextActive]}>Student Segmentation</Text></Pressable>
        </View>
      </Card>
      <Card>
        <View style={styles.search}>
          <Ionicons name="search" size={18} color={Colors.textMuted}/>
          <TextInput value={search} onChangeText={setSearch} placeholder={tab==='readiness'?'Search student, scholarship or application...':'Search students or segments...'} placeholderTextColor={Colors.textMuted} style={{ flex:1,color:Colors.text }}/>
        </View>
        {tab==='segmentation' && <View style={styles.filters}>{segmentNames.map((name)=><Pressable key={name} onPress={()=>setSegmentFilter(name)} style={[styles.filter,segmentFilter===name&&styles.filterActive]}><Text style={[styles.filterText,segmentFilter===name&&styles.filterTextActive]}>{name==='All'?'All':name.replace(' Students','')}</Text></Pressable>)}</View>}
      </Card>

      {loading ? <LoadingState message="Calculating rule-based results..." /> : tab==='readiness' ? (
        filteredReadiness.length===0 ? <EmptyState title="No readiness assessments" message="Applications will appear here after assessment." /> :
        filteredReadiness.map((item)=>(
          <Card key={item.application_id}>
            <Pressable onPress={()=>setExpanded(expanded===item.application_id?null:item.application_id)}>
              <View style={styles.row}>
                <View style={{ flex:1 }}>
                  <Text style={Typography.h3}>{item.student_name}</Text>
                  <Text style={Typography.caption}>{item.scholarship_name} · {item.application_id.slice(0,8)}</Text>
                </View>
                <View style={{ alignItems:'flex-end' }}>
                  <Text style={[Typography.h2,{ color:item.readiness_score>=70?Colors.success:Colors.accent }]}>{item.readiness_score}/100</Text>
                  <StatusBadge status={item.eligibility_status} />
                </View>
              </View>
              <Text style={[Typography.caption,{ marginTop:Spacing.sm }]}>{item.readiness_category} · {item.assessment_status}</Text>
              {expanded===item.application_id && (
                <View style={styles.details}>
                  {Object.entries(item.category_breakdown).map(([key,value])=>(
                    <View key={key} style={styles.detailRow}>
                      <Text style={Typography.caption}>{key.replace(/_/g,' ')}</Text>
                      <Text style={Typography.body}>{value.score}/{value.maximum}</Text>
                    </View>
                  ))}
                  {item.strengths.length>0 && <Text style={Typography.body}>Strengths: {item.strengths.join('; ')}</Text>}
                  {item.areas_to_improve.length>0 && <Text style={Typography.body}>Areas to improve: {item.areas_to_improve.join('; ')}</Text>}
                  {item.missing_information.length>0 && <Text style={Typography.body}>Missing: {item.missing_information.join(', ')}</Text>}
                  <Text style={Typography.caption}>Rule {item.rule_version} · {new Date(item.assessment_date).toLocaleString()}</Text>
                </View>
              )}
            </Pressable>
          </Card>
        ))
      ) : (
        <>
          <Card>
            <Text style={Typography.h3}>Segmentation Summary</Text>
            <Text style={Typography.body}>{segments.length} classified student records</Text>
            <View style={styles.summaryGrid}>
              {segmentNames.filter((name)=>name!== 'All').map((name)=>(
                <View key={name} style={styles.summaryTile}><Text style={Typography.h2}>{counts[name]??0}</Text><Text style={Typography.caption}>{name.replace(' Students','')}</Text></View>
              ))}
            </View>
          </Card>
          {filteredSegments.length===0 ? <EmptyState title="No matching students" message="Change the segment or search filter." /> :
            filteredSegments.map((item)=>(
              <Card key={item.student_id}>
                <View style={styles.row}>
                  <View style={{ flex:1 }}>
                    <Text style={Typography.h3}>{item.student_name}</Text>
                    <Text style={Typography.caption}>Primary: {item.primary_segment}</Text>
                    {item.matching_segments.length>1 && <Text style={Typography.caption}>Also: {item.matching_segments.filter((v)=>v!==item.primary_segment).join(', ')}</Text>}
                  </View>
                  <Pressable onPress={()=>setExpanded(expanded===item.student_id?null:item.student_id)}><Ionicons name={expanded===item.student_id?'chevron-up':'chevron-down'} size={20} color={Colors.textMuted}/></Pressable>
                </View>
                {expanded===item.student_id && <View style={styles.details}>{Object.entries(item.reasoning).map(([segment,reason])=><View key={segment} style={{ marginBottom:Spacing.xs }}><Text style={[Typography.body,{ fontWeight:'600' }]}>{segment}</Text><Text style={Typography.caption}>{reason}</Text></View>)}<Text style={Typography.caption}>Rule {item.rule_version} · {new Date(item.assessment_timestamp).toLocaleString()}</Text></View>}
              </Card>
            ))}
        </>
      )}
    </ScreenContainer>
  );
}

const styles=StyleSheet.create({
  refresh:{ width:36,height:36,borderRadius:18,alignItems:'center',justifyContent:'center',backgroundColor:Colors.primaryLight },
  tabs:{ flexDirection:'row',gap:Spacing.sm },
  tab:{ flex:1,paddingVertical:10,borderRadius:Radius.sm,alignItems:'center',backgroundColor:Colors.surfaceAlt },
  tabActive:{ backgroundColor:Colors.primary },
  tabText:{ color:Colors.textSecondary,fontWeight:'600',fontSize:12 },
  tabTextActive:{ color:Colors.white },
  search:{ flexDirection:'row',alignItems:'center',gap:Spacing.sm,borderWidth:1,borderColor:Colors.border,borderRadius:Radius.sm,paddingHorizontal:Spacing.md,height:44 },
  filters:{ flexDirection:'row',flexWrap:'wrap',gap:Spacing.xs,marginTop:Spacing.sm },
  filter:{ borderWidth:1,borderColor:Colors.border,borderRadius:Radius.pill,paddingHorizontal:10,paddingVertical:6 },
  filterActive:{ backgroundColor:Colors.primary,borderColor:Colors.primary },
  filterText:{ color:Colors.textSecondary,fontSize:11 },
  filterTextActive:{ color:Colors.white },
  row:{ flexDirection:'row',justifyContent:'space-between',alignItems:'flex-start',gap:Spacing.sm },
  details:{ borderTopWidth:1,borderTopColor:Colors.border,marginTop:Spacing.sm,paddingTop:Spacing.sm,gap:Spacing.xs },
  detailRow:{ flexDirection:'row',justifyContent:'space-between',borderBottomWidth:1,borderBottomColor:Colors.border,paddingVertical:4 },
  summaryGrid:{ flexDirection:'row',flexWrap:'wrap',gap:Spacing.sm,marginTop:Spacing.sm },
  summaryTile:{ minWidth:120,flexGrow:1,borderWidth:1,borderColor:Colors.border,borderRadius:Radius.sm,padding:Spacing.sm,backgroundColor:Colors.surfaceAlt },
});
