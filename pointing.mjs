// Both the UI and the command handler use the drive's non-flipped AZ/EL range.
export function targetIssue(target){
  if(!target?.visible||!Number.isFinite(target.az)||!Number.isFinite(target.el)||
     target.az<0||target.az>=360||target.el<=0||target.el>90)
    return 'Select a visible satellite above the horizon.'
  if(Number(target.el.toFixed(2))===0)return 'Target rounds to the horizon at drive precision.'
  return ''
}
export function driveIssue(drive){
  if(drive.error)return drive.error
  if(!Number.isFinite(drive.az)||!Number.isFinite(drive.el))return 'Waiting for drive position.'
  if(drive.moving)return 'Drive is moving.'
  return drive.blocked||''
}
